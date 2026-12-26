import * as THREE from 'three';
import {
  computeBookshelfPerimeterGarlandSpec,
  cycleBookshelfGarlandMode,
  evaluateBookPullOffset,
  evaluateGarlandBulbTwinkle,
  generateBookshelfBooks,
  getGarlandPatternLabel,
  STUDIO_BOOKSHELF_PLACEMENT,
  type GarlandEdgeId,
  type GarlandLightingMood,
  type GarlandPatternMode,
  type StudioBookshelfPlacement,
} from './bookshelfGarlandMath';

export interface StudioBookshelfGarlandOptions {
  woodTrimMat: THREE.Material;
  sillWoodMat: THREE.Material;
  brassMat: THREE.Material;
  warmGlowTex: THREE.Texture;
  placement?: StudioBookshelfPlacement;
  enablePointLight?: boolean;
  initialStudioMode?: boolean;
  initialReducedMotion?: boolean;
}

export interface StudioBookshelfGarlandRig {
  root: THREE.Group;
  hitProxy: THREE.Mesh;
  update: (dt: number, elapsedSec: number) => void;
  setMood: (mood: GarlandLightingMood) => void;
  setBloodMoon: (active: boolean) => void;
  setStudioMode: (active: boolean) => void;
  setReducedMotion: (reduced: boolean) => void;
  setHovered: (hovered: boolean) => void;
  triggerEasterEgg: () => { mode: GarlandPatternMode; label: string; bookIndex: number };
  disposables: Array<{ dispose: () => void }>;
}

// Reusable scratch objects (zero per-frame heap allocations)
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _bulbColor = new THREE.Color();
const _haloColor = new THREE.Color();

// Palette anchor colors for warm fairy-light temperature, winter starlight & Blood Moon shift
const COLOR_HONEY_AMBER = new THREE.Color(0xffa43c);
const COLOR_WARM_GOLD = new THREE.Color(0xffd078);
const COLOR_CHAMPAGNE = new THREE.Color(0xfff4d4);
const COLOR_WINTER_STAR = new THREE.Color(0xdcebff);
const COLOR_BLOOD_EMBER = new THREE.Color(0xff6b3d);
const COLOR_BLOOD_GOLD = new THREE.Color(0xffb86c);

/**
 * Builds a handcrafted oiled-walnut studio bookshelf filled with vintage hardcover books,
 * brass bookends, and a miniature ceramic vase accent, framed around its entire 4-edge
 * perimeter by animated twinkling fairy-light garlands.
 */
export function createStudioBookshelfGarland(
  options: StudioBookshelfGarlandOptions,
): StudioBookshelfGarlandRig {
  const {
    woodTrimMat,
    sillWoodMat,
    brassMat,
    warmGlowTex,
    placement = STUDIO_BOOKSHELF_PLACEMENT,
    enablePointLight = true,
    initialStudioMode = true,
    initialReducedMotion = false,
  } = options;

  const root = new THREE.Group();
  root.name = 'StudioBookshelfGarland';

  const disposables: Array<{ dispose: () => void }> = [];
  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const {
    centerX,
    width,
    bottomY,
    topY,
    height,
    depth,
    backZ,
    frontZ,
    shelfThickness,
    sideThickness,
    corniceHeight,
    corniceOverhangX,
    corniceOverhangZ,
  } = placement;

  const centerY = (bottomY + topY) * 0.5;
  const centerZ = (backZ + frontZ) * 0.5;
  const shelfFloorY = bottomY + shelfThickness;

  // Companion dark walnut interior backing material (slightly darker recessed shadow feel)
  const backPanelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3a2518,
      roughness: 0.78,
      metalness: 0.04,
      envMapIntensity: 0.25,
    }),
  );

  // 1. Recessed walnut back beadboard panel
  const backPanel = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width - sideThickness * 1.4, height - 0.04, 0.022)),
    backPanelMat,
  );
  backPanel.position.set(centerX, centerY, backZ + 0.015);
  backPanel.receiveShadow = true;
  root.add(backPanel);

  // Subtle vertical beadboard ribs across the back panel for handcrafted depth
  const ribGeo = trackGeo(new THREE.BoxGeometry(0.012, height - shelfThickness - corniceHeight - 0.01, 0.012));
  const ribCount = 9;
  for (let i = 0; i < ribCount; i++) {
    const u = (i + 1) / (ribCount + 1);
    const rx = centerX - (width * 0.5 - sideThickness) + u * (width - sideThickness * 2);
    const rib = new THREE.Mesh(ribGeo, woodTrimMat);
    rib.position.set(rx, centerY - 0.004, backZ + 0.028);
    root.add(rib);
  }

  // 2. Lower walnut shelf board + satin rounded bullnose front lip + under-apron bead
  const shelfBoard = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width + 0.04, shelfThickness, depth)),
    sillWoodMat,
  );
  shelfBoard.position.set(centerX, bottomY + shelfThickness * 0.5, centerZ);
  shelfBoard.castShadow = false;
  shelfBoard.receiveShadow = true;
  root.add(shelfBoard);

  const bullnoseR = shelfThickness * 0.5;
  const shelfBullnose = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(bullnoseR, bullnoseR, width + 0.04, 12)),
    sillWoodMat,
  );
  shelfBullnose.rotation.z = Math.PI / 2;
  shelfBullnose.position.set(centerX, bottomY + bullnoseR, frontZ);
  root.add(shelfBullnose);

  const lowerApron = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(width - 0.08, 0.036, 0.046)),
    woodTrimMat,
  );
  lowerApron.position.set(centerX, bottomY - 0.018, backZ + 0.026);
  root.add(lowerApron);

  // 3. Left & right routed walnut side cheeks
  const cheekH = height - shelfThickness - corniceHeight * 0.5;
  const cheekGeo = trackGeo(new THREE.BoxGeometry(sideThickness, cheekH, depth - 0.012));
  const leftCheek = new THREE.Mesh(cheekGeo, woodTrimMat);
  leftCheek.position.set(
    centerX - width * 0.5 + sideThickness * 0.5,
    shelfFloorY + cheekH * 0.5,
    centerZ - 0.004,
  );
  root.add(leftCheek);

  const rightCheek = new THREE.Mesh(cheekGeo, woodTrimMat);
  rightCheek.position.set(
    centerX + width * 0.5 - sideThickness * 0.5,
    shelfFloorY + cheekH * 0.5,
    centerZ - 0.004,
  );
  root.add(rightCheek);

  // 4. Stepped architectural crown cornice molding capping the top of the bookshelf
  const corniceMainH = corniceHeight * 0.58;
  const corniceTopCap = new THREE.Mesh(
    trackGeo(
      new THREE.BoxGeometry(
        width + corniceOverhangX * 2,
        corniceMainH,
        depth + corniceOverhangZ,
      ),
    ),
    sillWoodMat,
  );
  corniceTopCap.position.set(
    centerX,
    topY - corniceMainH * 0.5,
    centerZ + corniceOverhangZ * 0.5,
  );
  root.add(corniceTopCap);

  const corniceCoveH = corniceHeight * 0.44;
  const corniceCove = new THREE.Mesh(
    trackGeo(
      new THREE.BoxGeometry(
        width + corniceOverhangX * 0.9,
        corniceCoveH,
        depth + corniceOverhangZ * 0.45,
      ),
    ),
    woodTrimMat,
  );
  corniceCove.position.set(
    centerX,
    topY - corniceMainH - corniceCoveH * 0.5,
    centerZ + corniceOverhangZ * 0.22,
  );
  root.add(corniceCove);

  // 5. Two sculpted S-scroll wooden corbel brackets supporting the left & right underside flanks
  //    (placed near outer edges so they frame the space cleanly beside the fox mural's narrow spire)
  const corbelShape = new THREE.Shape();
  corbelShape.moveTo(0, 0);
  corbelShape.lineTo(0.18, 0);
  corbelShape.bezierCurveTo(0.18, -0.04, 0.11, -0.055, 0.09, -0.105);
  corbelShape.bezierCurveTo(0.075, -0.145, 0.036, -0.175, 0, -0.195);
  corbelShape.closePath();

  const corbelGeo = trackGeo(
    new THREE.ExtrudeGeometry(corbelShape, {
      depth: 0.044,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
    }),
  );
  corbelGeo.rotateY(-Math.PI / 2);

  for (const offsetX of [-width * 0.41, width * 0.41]) {
    const corbel = new THREE.Mesh(corbelGeo, woodTrimMat);
    corbel.position.set(centerX + offsetX + 0.022, bottomY + 0.002, backZ + 0.012);
    root.add(corbel);
  }

  // 6. Stylized literary hardcover books + recessed parchment page blocks + brass spine bands
  const bookSpecs = generateBookshelfBooks(placement);
  const pageBlockMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe9dfc8,
      roughness: 0.9,
      metalness: 0.0,
    }),
  );
  const bookMatCache = new Map<number, THREE.MeshStandardMaterial>();
  const getBookMat = (hex: number): THREE.MeshStandardMaterial => {
    let mat = bookMatCache.get(hex);
    if (!mat) {
      mat = trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.76,
          metalness: 0.05,
          envMapIntensity: 0.3,
        }),
      );
      bookMatCache.set(hex, mat);
    }
    return mat;
  };

  const unitBoxGeo = trackGeo(new THREE.BoxGeometry(1, 1, 1));
  const booksGroup = new THREE.Group();
  booksGroup.position.set(centerX, shelfFloorY, centerZ + 0.01);
  root.add(booksGroup);

  const interactiveBooks: Array<{
    node: THREE.Group;
    baseZ: number;
    baseTiltZ: number;
    horizontal: boolean;
  }> = [];

  for (const b of bookSpecs) {
    const bookNode = new THREE.Group();
    bookNode.position.set(b.localX, b.localY, b.localZ);
    if (b.tiltZ !== 0) {
      bookNode.rotation.z = b.tiltZ;
    }
    interactiveBooks.push({
      node: bookNode,
      baseZ: b.localZ,
      baseTiltZ: b.tiltZ,
      horizontal: b.horizontal,
    });

    const coverMat = getBookMat(b.coverHex);

    // Main book body (slightly recessed on top/back for realistic page block contrast)
    const spineShell = new THREE.Mesh(unitBoxGeo, coverMat);
    spineShell.scale.set(b.width, b.height, b.depth);
    bookNode.add(spineShell);

    // Warm cream parchment page block peeking cleanly along top/outer edge
    const pageInset = new THREE.Mesh(unitBoxGeo, pageBlockMat);
    if (b.horizontal) {
      pageInset.scale.set(b.width * 0.94, b.height * 0.74, b.depth * 0.95);
      pageInset.position.set(b.width * 0.022, 0, -b.depth * 0.012);
    } else {
      pageInset.scale.set(b.width * 0.78, b.height * 0.96, b.depth * 0.94);
      pageInset.position.set(0, b.height * 0.022, -b.depth * 0.018);
    }
    bookNode.add(pageInset);

    // Fine metallic gold/brass spine bands along the front-facing spine
    if (b.hasGoldBands) {
      if (b.horizontal) {
        for (const frac of [-0.32, 0.32]) {
          const band = new THREE.Mesh(unitBoxGeo, brassMat);
          band.scale.set(0.012, b.height * 0.96, 0.008);
          band.position.set(b.width * frac, 0, b.depth * 0.5 + 0.002);
          bookNode.add(band);
        }
      } else {
        for (const frac of [-0.32, 0.34]) {
          const band = new THREE.Mesh(unitBoxGeo, brassMat);
          band.scale.set(b.width * 0.96, 0.011, 0.008);
          band.position.set(0, b.height * frac, b.depth * 0.5 + 0.002);
          bookNode.add(band);
        }
        // Subtle antique spine title label plate on select volumes
        if (b.id % 3 === 0) {
          const plate = new THREE.Mesh(unitBoxGeo, pageBlockMat);
          plate.scale.set(b.width * 0.72, b.height * 0.16, 0.006);
          plate.position.set(0, b.height * 0.12, b.depth * 0.5 + 0.0025);
          bookNode.add(plate);
        }
      }
    }

    booksGroup.add(bookNode);
  }

  // 7. Cozy shelf accents: vintage brass bookend on the far left & tiny glazed bud vase on the right stack
  const bookendBase = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.08, 0.012, 0.14)), brassMat);
  bookendBase.position.set(-width * 0.5 + sideThickness + 0.055, 0.006, 0.02);
  booksGroup.add(bookendBase);
  const bookendFin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.012, 0.17, 0.13)), brassMat);
  bookendFin.position.set(-width * 0.5 + sideThickness + 0.022, 0.088, 0.02);
  booksGroup.add(bookendFin);

  const horizontalTopY = 0.074 + 0.062; // top of the 2-book horizontal stack on the right
  const stackX = width * 0.5 - sideThickness - 0.04 - 0.21;
  const ceramicMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe8dfd0,
      roughness: 0.34,
      metalness: 0.06,
      envMapIntensity: 0.55,
    }),
  );
  const vaseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.052, 0.045),
    new THREE.Vector2(0.048, 0.095),
    new THREE.Vector2(0.024, 0.145),
    new THREE.Vector2(0.032, 0.168),
    new THREE.Vector2(0.024, 0.168),
  ];
  const vaseMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(vaseProfile, 16)), ceramicMat);
  vaseMesh.position.set(stackX - 0.01, horizontalTopY, 0.01);
  booksGroup.add(vaseMesh);

  // Delicate brass rim collar around the vase neck
  const vaseCollar = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.026, 0.004, 8, 16)), brassMat);
  vaseCollar.rotation.x = Math.PI / 2;
  vaseCollar.position.set(stackX - 0.01, horizontalTopY + 0.142, 0.01);
  booksGroup.add(vaseCollar);

  // Two slender dried eucalyptus stems rising gently from the bud vase
  const stemMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x566c54,
      roughness: 0.82,
      metalness: 0.0,
    }),
  );
  const stemGeo = trackGeo(new THREE.CylinderGeometry(0.003, 0.004, 0.16, 6));
  const leafGeo = trackGeo(new THREE.SphereGeometry(0.014, 7, 6));
  leafGeo.scale(1.0, 0.45, 0.72);
  const sprigNodes: Array<{ node: THREE.Group; baseTiltZ: number; baseTiltX: number }> = [];
  for (const [tiltZ, tiltX, hOff] of [
    [-0.18, 0.08, 0.0],
    [0.24, -0.06, 0.02],
  ] as const) {
    const sprig = new THREE.Group();
    sprig.position.set(stackX - 0.01, horizontalTopY + 0.145, 0.01);
    sprig.rotation.set(tiltX, 0, tiltZ);
    const stem = new THREE.Mesh(stemGeo, stemMat);
    stem.position.y = 0.075 + hOff * 0.5;
    sprig.add(stem);
    for (let li = 0; li < 4; li++) {
      const leaf = new THREE.Mesh(leafGeo, stemMat);
      const side = li % 2 === 0 ? 1 : -1;
      leaf.position.set(side * 0.014, 0.06 + li * 0.028, 0);
      leaf.rotation.z = side * 0.45;
      sprig.add(leaf);
    }
    booksGroup.add(sprig);
    sprigNodes.push({ node: sprig, baseTiltZ: tiltZ, baseTiltX: tiltX });
  }

  // 8. Animated Twinkling Perimeter Fairy-Light Garlands wrapping all 4 edges of the bookshelf
  const garlandSpec = computeBookshelfPerimeterGarlandSpec(placement);
  const wireMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x241711,
      roughness: 0.72,
      metalness: 0.22,
    }),
  );

  // 4 braided perimeter catenary wire strands (top, right, bottom, left)
  const edges: GarlandEdgeId[] = ['top', 'right', 'bottom', 'left'];
  for (const edge of edges) {
    const pts = garlandSpec.strands[edge].map(([x, y, z]) => new THREE.Vector3(x, y, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubularSegs = edge === 'top' || edge === 'bottom' ? 40 : 22;
    const wireGeo = trackGeo(new THREE.TubeGeometry(curve, tubularSegs, 0.0055, 6, false));
    const wireMesh = new THREE.Mesh(wireGeo, wireMat);
    root.add(wireMesh);
  }

  // Tiny brass corner anchor pins securing the garland cleanly around the bookshelf cornice & base
  const pinGeo = trackGeo(new THREE.SphereGeometry(0.011, 8, 8));
  for (const [px, py, pz] of garlandSpec.cornerPins) {
    const pin = new THREE.Mesh(pinGeo, brassMat);
    pin.position.set(px, py, pz);
    root.add(pin);
  }

  // Instanced tiny brass lamp sockets + instanced glowing glass bulbs (1 draw call each!)
  const bulbCount = garlandSpec.bulbs.length;
  const socketGeo = trackGeo(new THREE.CylinderGeometry(0.008, 0.01, 0.014, 8));
  const socketInstanced = new THREE.InstancedMesh(socketGeo, brassMat, bulbCount);
  for (let i = 0; i < bulbCount; i++) {
    const b = garlandSpec.bulbs[i];
    const sockOffsetY = b.edge === 'top' || b.edge === 'bottom' ? 0.012 : 0;
    const sockOffsetX = b.edge === 'left' ? 0.008 : b.edge === 'right' ? -0.008 : 0;
    _pos.set(b.x + sockOffsetX, b.y + sockOffsetY, b.z - 0.006);
    _quat.identity();
    _scale.set(1, 1, 1);
    _mat4.compose(_pos, _quat, _scale);
    socketInstanced.setMatrixAt(i, _mat4);
  }
  socketInstanced.instanceMatrix.needsUpdate = true;
  socketInstanced.computeBoundingSphere();
  root.add(socketInstanced);

  const bulbGeo = trackGeo(new THREE.SphereGeometry(0.0185, 10, 8));
  // MeshBasicMaterial with per-instance color yields crisp, self-luminous warm filaments in 1 draw call
  const bulbMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
    }),
  );
  const bulbInstanced = new THREE.InstancedMesh(bulbGeo, bulbMat, bulbCount);
  bulbInstanced.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  root.add(bulbInstanced);

  // Individual additive radial glow halo sprites for independent organic per-bulb twinkling
  const haloSprites: THREE.Sprite[] = [];
  const haloMaterials: THREE.SpriteMaterial[] = [];
  for (let i = 0; i < bulbCount; i++) {
    const b = garlandSpec.bulbs[i];
    const haloMat = trackMat(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        color: 0xffc468,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    );
    const halo = new THREE.Sprite(haloMat);
    halo.position.set(b.x, b.y, b.z + 0.012);
    halo.scale.set(0.18, 0.18, 1);
    root.add(halo);
    haloSprites.push(halo);
    haloMaterials.push(haloMat);
  }

  // Optional subtle warm unshadowed fill light bathing the shelf books and adjacent wallpaper
  let shelfGlowLight: THREE.PointLight | null = null;
  if (enablePointLight) {
    shelfGlowLight = new THREE.PointLight(0xffb85e, 0.85, 3.3, 2);
    shelfGlowLight.position.set(centerX, centerY, frontZ + 0.38);
    root.add(shelfGlowLight);
  }

  // Invisible hit proxy covering the bookshelf & perimeter garlands for effortless clicking
  const hitGeo = trackGeo(
    new THREE.BoxGeometry(width + 0.18, height + 0.14, depth + 0.16),
  );
  const hitMat = trackMat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthWrite: false,
      colorWrite: false,
    }),
  );
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  hitProxy.name = 'StudioBookshelfHitProxy';
  hitProxy.position.set(centerX, centerY, centerZ + 0.04);
  root.add(hitProxy);

  let currentMood: GarlandLightingMood = 'lamp';
  let bloodMoonActive = false;
  let studioModeActive = initialStudioMode;
  let reducedMotionActive = initialReducedMotion;
  let patternMode: GarlandPatternMode = 'cozy-twinkle';
  let hovered = false;
  let lastAppliedElapsed = 0;
  let activeBookIdx = -1;
  let activeBookStartSec = -10;
  const bookPullDurationSec = 1.25;
  let clickPulseStartSec = -10;
  let clickCounter = 0;

  const applyGarlandFrame = (elapsedSec: number) => {
    const isBloodMoon = bloodMoonActive && currentMood === 'twilight';
    const sinceClick = elapsedSec - clickPulseStartSec;
    const clickBoost =
      sinceClick >= 0 && sinceClick < 0.9 ? Math.sin((sinceClick / 0.9) * Math.PI) * 0.48 : 0;
    const pulseBoost = (hovered ? 0.16 : 0) + clickBoost;

    let brightnessSum = 0;

    for (let i = 0; i < bulbCount; i++) {
      const b = garlandSpec.bulbs[i];
      const sample = evaluateGarlandBulbTwinkle(b, elapsedSec, {
        studioActive: studioModeActive,
        reducedMotion: reducedMotionActive,
        mood: currentMood,
        bloodMoon: isBloodMoon,
        patternMode,
        pulseBoost,
      });

      brightnessSum += sample.brightness;

      // Update bulb instance matrix (subtle luminous breathing scale)
      _pos.set(b.x, b.y, b.z);
      _quat.identity();
      _scale.setScalar(sample.bulbScale);
      _mat4.compose(_pos, _quat, _scale);
      bulbInstanced.setMatrixAt(i, _mat4);

      // Blend rich honey amber -> warm gold -> bright champagne/winter starlight at sparkle crests
      if (isBloodMoon) {
        _bulbColor.copy(COLOR_BLOOD_EMBER).lerp(COLOR_BLOOD_GOLD, sample.sparkleMix);
        _haloColor.copy(COLOR_BLOOD_EMBER).lerp(COLOR_WARM_GOLD, sample.sparkleMix * 0.72);
      } else if (patternMode === 'starlight') {
        _bulbColor.copy(COLOR_WARM_GOLD).lerp(COLOR_WINTER_STAR, sample.sparkleMix * 0.85);
        _haloColor.copy(COLOR_CHAMPAGNE).lerp(COLOR_WINTER_STAR, sample.sparkleMix * 0.78);
      } else {
        _bulbColor.copy(COLOR_HONEY_AMBER).lerp(COLOR_WARM_GOLD, 0.45 + b.colorTemp * 0.35);
        _bulbColor.lerp(COLOR_CHAMPAGNE, sample.sparkleMix * 0.72);
        _haloColor.copy(COLOR_HONEY_AMBER).lerp(COLOR_WARM_GOLD, sample.sparkleMix * 0.65);
      }

      // Modulate bulb brightness cleanly across cozy amber dim -> crisp champagne sparkle
      const lum = Math.max(0.30, Math.min(1.52, 0.30 + sample.brightness * 0.76));
      _bulbColor.multiplyScalar(lum);
      bulbInstanced.setColorAt(i, _bulbColor);

      // Update independent per-bulb additive halo sprite
      const sprite = haloSprites[i];
      const haloMat = haloMaterials[i];
      sprite.scale.set(sample.haloScale, sample.haloScale, 1);
      haloMat.opacity = sample.haloOpacity;
      haloMat.color.copy(_haloColor);
    }

    bulbInstanced.instanceMatrix.needsUpdate = true;
    if (bulbInstanced.instanceColor) {
      bulbInstanced.instanceColor.needsUpdate = true;
    }

    // Animate secret clicked book pull-out & delicate eucalyptus vase sprig sway
    const bookElapsed = elapsedSec - activeBookStartSec;
    const pullZ = evaluateBookPullOffset(bookElapsed, bookPullDurationSec);
    for (let i = 0; i < interactiveBooks.length; i++) {
      const entry = interactiveBooks[i];
      if (i === activeBookIdx && pullZ > 0) {
        entry.node.position.z = entry.baseZ + pullZ;
        entry.node.rotation.z = entry.baseTiltZ + (entry.horizontal ? 0 : pullZ * 0.55);
      } else {
        entry.node.position.z = entry.baseZ;
        entry.node.rotation.z = entry.baseTiltZ;
      }
    }

    const swayAmp =
      bookElapsed >= 0 && bookElapsed < bookPullDurationSec
        ? Math.sin((bookElapsed / bookPullDurationSec) * Math.PI) *
          Math.sin(bookElapsed * 15) *
          0.11
        : 0;
    for (let i = 0; i < sprigNodes.length; i++) {
      const s = sprigNodes[i];
      s.node.rotation.z = s.baseTiltZ + swayAmp * (i === 0 ? 1 : -0.85);
    }

    if (shelfGlowLight) {
      const avgBrightness = brightnessSum / Math.max(1, bulbCount);
      const moodFactor =
        currentMood === 'daylight' ? 0.36 : currentMood === 'twilight' ? 1.12 : 0.92;
      shelfGlowLight.color.setHex(
        isBloodMoon ? 0xff7c4c : patternMode === 'starlight' ? 0xe8e8ff : 0xffb85e,
      );
      shelfGlowLight.intensity = avgBrightness * moodFactor * (studioModeActive ? 0.82 : 0.45);
    }

    lastAppliedElapsed = elapsedSec;
  };

  // Seed initial matrices, colors, and bounding sphere before first render
  applyGarlandFrame(0);
  bulbInstanced.computeBoundingSphere();

  const triggerEasterEgg = (): { mode: GarlandPatternMode; label: string; bookIndex: number } => {
    patternMode = cycleBookshelfGarlandMode(patternMode);
    clickPulseStartSec = lastAppliedElapsed;
    const uprightIndices = interactiveBooks
      .map((entry, idx) => (entry.horizontal ? -1 : idx))
      .filter((idx) => idx >= 0);
    activeBookIdx =
      uprightIndices.length > 0
        ? uprightIndices[(clickCounter * 3 + 2) % uprightIndices.length]
        : 0;
    activeBookStartSec = lastAppliedElapsed;
    clickCounter += 1;
    applyGarlandFrame(lastAppliedElapsed);
    return {
      mode: patternMode,
      label: getGarlandPatternLabel(patternMode),
      bookIndex: activeBookIdx,
    };
  };

  return {
    root,
    hitProxy,
    update: (_dt: number, elapsedSec: number) => {
      if (reducedMotionActive && elapsedSec - clickPulseStartSec > bookPullDurationSec && lastAppliedElapsed > 0) {
        return;
      }
      applyGarlandFrame(elapsedSec);
    },
    setMood: (mood: GarlandLightingMood) => {
      currentMood = mood;
      if (mood !== 'twilight') {
        bloodMoonActive = false;
      }
      applyGarlandFrame(Math.max(0, lastAppliedElapsed));
    },
    setBloodMoon: (active: boolean) => {
      bloodMoonActive = active && currentMood === 'twilight';
      applyGarlandFrame(Math.max(0, lastAppliedElapsed));
    },
    setStudioMode: (active: boolean) => {
      if (studioModeActive === active) return;
      studioModeActive = active;
      applyGarlandFrame(Math.max(0, lastAppliedElapsed));
    },
    setReducedMotion: (reduced: boolean) => {
      if (reducedMotionActive === reduced) return;
      reducedMotionActive = reduced;
      applyGarlandFrame(Math.max(0, lastAppliedElapsed));
    },
    setHovered: (nextHovered: boolean) => {
      if (hovered === nextHovered) return;
      hovered = nextHovered;
      applyGarlandFrame(Math.max(0, lastAppliedElapsed));
    },
    triggerEasterEgg,
    disposables,
  };
}
