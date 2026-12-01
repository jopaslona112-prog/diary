import * as THREE from 'three';
import type { DuelFighterSpec } from './troyBattleEffectsMath';

export interface SculptedFighterRig {
  spec: DuelFighterSpec;
  root: THREE.Group;
  upperBody: THREE.Group;
  weaponArm: THREE.Group;
  shieldArm: THREE.Group;
  cape?: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  fwdX: number;
  fwdZ: number;
}

export interface SculptedWarriorLibrary {
  buildWarrior: (spec: DuelFighterSpec) => SculptedFighterRig;
  shieldDishGeo: THREE.BufferGeometry;
  spearShaftGeo: THREE.BufferGeometry;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Enables real-time shadow casting & receiving across all structural meshes of a sculpted
 * miniature while skipping emissive flame/ember tips.
 */
function applySculptedShadowFlags(
  root: THREE.Object3D,
  excludeMaterials?: ReadonlySet<THREE.Material>,
): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (excludeMaterials && !Array.isArray(obj.material) && excludeMaterials.has(obj.material)) {
      obj.castShadow = false;
      obj.receiveShadow = false;
      return;
    }
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
}

/**
 * Generates a subtle hammered-bronze micro-dimple bump texture so armor & shields gleam
 * like hand-forged museum bronze miniatures rather than flat plastic.
 */
function createHammeredBronzeBump(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);

  let seed = 0x3b81c4a1;
  const rand = () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  for (let i = 0; i < 340; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 5;
    const g = ctx.createRadialGradient(x, y, 0.5, x, y, r);
    g.addColorStop(0, 'rgba(104,104,104,0.45)');
    g.addColorStop(0.7, 'rgba(148,148,148,0.28)');
    g.addColorStop(1, 'rgba(128,128,128,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/**
 * Builds shared sculpted anatomical geometries & materials for museum-grade Greek/Trojan warriors.
 */
export function createSculptedWarriorLibrary(params: {
  bronzeMat: THREE.Material;
  goldMat: THREE.Material;
  steelMat: THREE.Material;
  skinMat: THREE.Material;
  leatherMat: THREE.Material;
  troyClothMat: THREE.Material;
  achaeanClothMat: THREE.Material;
  troyShieldMat: THREE.Material;
  achaeanShieldMat: THREE.Material;
  woodShaftMat: THREE.Material;
  fireTipMat: THREE.Material;
}): SculptedWarriorLibrary {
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

  const bronzeBump = trackTex(createHammeredBronzeBump());
  const troyBronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xcc8e42,
      bumpMap: bronzeBump,
      bumpScale: 0.0065,
      roughness: 0.29,
      metalness: 0.86,
      envMapIntensity: 0.98,
    }),
  );
  const achaeanBronzeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xb4a080,
      bumpMap: bronzeBump,
      bumpScale: 0.0065,
      roughness: 0.28,
      metalness: 0.88,
      envMapIntensity: 1.0,
    }),
  );
  const forgedGoldMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xebc25c,
      bumpMap: bronzeBump,
      bumpScale: 0.0055,
      roughness: 0.22,
      metalness: 0.94,
      envMapIntensity: 1.08,
    }),
  );

  // 1. Lathe-sculpted anatomical muscled cuirass (narrow waist -> broad ribcage -> armored shoulder collar)
  const cuirassPoints = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.017, 0.002),
    new THREE.Vector2(0.0155, 0.012), // tapered athletic waist
    new THREE.Vector2(0.0185, 0.024), // ribcage flare
    new THREE.Vector2(0.0235, 0.038), // sculpted pectoral chest
    new THREE.Vector2(0.022, 0.048),  // upper shoulder shelf
    new THREE.Vector2(0.011, 0.052),  // neck collar
    new THREE.Vector2(0.001, 0.052),
  ];
  const cuirassGeo = trackGeo(new THREE.LatheGeometry(cuirassPoints, 12));

  // 2. Sculpted pleated leather pteruges war-skirt
  const skirtPoints = [
    new THREE.Vector2(0.017, 0.026),
    new THREE.Vector2(0.020, 0.018),
    new THREE.Vector2(0.025, 0.006),
    new THREE.Vector2(0.027, 0.0),
  ];
  const skirtGeo = trackGeo(new THREE.LatheGeometry(skirtPoints, 10));

  // 3. Sculpted anatomical bronze calf greave + capsule muscular thigh + sandal foot
  const thighGeo = trackGeo(new THREE.CapsuleGeometry(0.0076, 0.020, 4, 7));
  const greavePoints = [
    new THREE.Vector2(0.0046, 0.0),
    new THREE.Vector2(0.0058, 0.012),
    new THREE.Vector2(0.0078, 0.024), // muscular calf swell
    new THREE.Vector2(0.0070, 0.034), // sculpted knee cap guard
    new THREE.Vector2(0.002, 0.036),
  ];
  const greaveGeo = trackGeo(new THREE.LatheGeometry(greavePoints, 8));
  const footGeo = trackGeo(new THREE.CapsuleGeometry(0.0046, 0.011, 4, 6));

  // 4. Sculpted Corinthian Bronze Helmet (bell crown with flared nape guard)
  const helmetPoints = [
    new THREE.Vector2(0.0178, 0.0),    // flared Corinthian neck brim
    new THREE.Vector2(0.0155, 0.006),
    new THREE.Vector2(0.0168, 0.016),  // helmet brow
    new THREE.Vector2(0.0152, 0.025),
    new THREE.Vector2(0.0095, 0.031),
    new THREE.Vector2(0.001, 0.033),
  ];
  const helmetCrownGeo = trackGeo(new THREE.LatheGeometry(helmetPoints, 12));

  // Sweeping Corinthian cheek-guard visor + nasal bar
  const cheekGeo = trackGeo(new THREE.BoxGeometry(0.0038, 0.014, 0.011));
  const nasalGeo = trackGeo(new THREE.BoxGeometry(0.0032, 0.011, 0.004));

  // 5. Sculpted sweeping fan Horsehair Helmet Crest (ExtrudeGeometry classical curved plume!)
  const crestShape = new THREE.Shape();
  crestShape.moveTo(-0.026, -0.008);
  crestShape.quadraticCurveTo(-0.022, 0.018, 0.0, 0.024);
  crestShape.quadraticCurveTo(0.022, 0.020, 0.024, 0.002);
  crestShape.quadraticCurveTo(0.014, 0.010, 0.0, 0.011);
  crestShape.quadraticCurveTo(-0.014, 0.008, -0.020, -0.014);
  crestShape.closePath();
  const crestGeo = trackGeo(
    new THREE.ExtrudeGeometry(crestShape, {
      depth: 0.006,
      bevelEnabled: true,
      bevelThickness: 0.0015,
      bevelSize: 0.0012,
      bevelSegments: 2,
    }),
  );
  crestGeo.translate(0, 0, -0.003);

  // 6. Concave Domed Hoplite Aspis Shield (sculpted shallow curved bowl + raised bronze rim)
  const shieldDishPoints = [
    new THREE.Vector2(0.0005, 0.011),
    new THREE.Vector2(0.016, 0.0095),
    new THREE.Vector2(0.030, 0.0055),
    new THREE.Vector2(0.039, 0.001),
    new THREE.Vector2(0.042, 0.0),
  ];
  const shieldDishGeo = trackGeo(new THREE.LatheGeometry(shieldDishPoints, 16));
  const shieldFaceGeo = trackGeo(new THREE.CircleGeometry(0.039, 16));
  const shieldRimGeo = trackGeo(new THREE.TorusGeometry(0.0405, 0.0034, 6, 18));

  // 7. Sculpted Greek Leaf-Bladed Xiphos Sword (ExtrudeGeometry tapered classical leaf blade)
  const swordShape = new THREE.Shape();
  swordShape.moveTo(-0.0042, 0);
  swordShape.lineTo(-0.0032, 0.024);
  swordShape.quadraticCurveTo(-0.0065, 0.056, 0, 0.088);
  swordShape.quadraticCurveTo(0.0065, 0.056, 0.0032, 0.024);
  swordShape.lineTo(0.0042, 0);
  swordShape.closePath();
  const swordBladeGeo = trackGeo(
    new THREE.ExtrudeGeometry(swordShape, {
      depth: 0.0024,
      bevelEnabled: true,
      bevelThickness: 0.0008,
      bevelSize: 0.0006,
      bevelSegments: 1,
    }),
  );
  swordBladeGeo.translate(0, 0, -0.0012);
  const swordGuardGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.0055, 0.0075));
  const swordGripGeo = trackGeo(new THREE.CylinderGeometry(0.0032, 0.0036, 0.024, 6));
  const swordPommelGeo = trackGeo(new THREE.SphereGeometry(0.0052, 6, 5));

  // 8. Sculpted Dory Spear with leaf spearhead & bronze butt-spike (sauroter)
  const spearShaftGeo = trackGeo(new THREE.CylinderGeometry(0.0027, 0.0030, 0.225, 6));
  const spearHeadGeo = trackGeo(new THREE.ConeGeometry(0.0072, 0.032, 4));
  const spearButtGeo = trackGeo(new THREE.ConeGeometry(0.0045, 0.020, 5));

  // 9. Sculpted Double-Curved Composite Recurve Bow (TubeGeometry along authentic Cupid's-bow curve!)
  const bowCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.048, -0.006),
    new THREE.Vector3(0, 0.026, 0.018),
    new THREE.Vector3(0, 0.0, 0.010),
    new THREE.Vector3(0, -0.026, 0.018),
    new THREE.Vector3(0, -0.048, -0.006),
  ]);
  const bowArcGeo = trackGeo(new THREE.TubeGeometry(bowCurve, 14, 0.0028, 5, false));
  const bowStringGeo = trackGeo(new THREE.CylinderGeometry(0.0011, 0.0011, 0.096, 4));
  const bowArrowGeo = trackGeo(new THREE.CylinderGeometry(0.0018, 0.0018, 0.088, 4));

  // 10. Sculpted 3D Billowing Ripple Cloak (S-curve folded fabric mesh)
  const capeGeo = trackGeo(new THREE.PlaneGeometry(0.062, 0.092, 6, 8));
  const cPos = capeGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < cPos.count; i++) {
    const cx = cPos.getX(i);
    const cy = cPos.getY(i);
    const ny = (0.046 - cy) / 0.092; // 0 at shoulders -> 1 at bottom hem
    const flare = 1 + ny * 0.42;
    const rippleZ = Math.sin(cx * 95) * 0.006 * ny - ny * ny * 0.024;
    cPos.setXYZ(i, cx * flare, cy, rippleZ);
  }
  cPos.needsUpdate = true;
  capeGeo.computeVertexNormals();

  // Shared anatomical limb & head pieces
  const beltGeo = trackGeo(new THREE.TorusGeometry(0.0175, 0.0036, 5, 12));
  const shoulderGeo = trackGeo(new THREE.SphereGeometry(0.0115, 8, 6));
  const upperArmGeo = trackGeo(new THREE.CapsuleGeometry(0.0062, 0.016, 4, 6));
  const forearmGeo = trackGeo(new THREE.CapsuleGeometry(0.0056, 0.016, 4, 6));
  const handGeo = trackGeo(new THREE.SphereGeometry(0.0055, 6, 5));
  const neckGeo = trackGeo(new THREE.CylinderGeometry(0.0068, 0.0082, 0.014, 7));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.0135, 9, 7));

  const shadowExcludeMats = new Set<THREE.Material>([params.fireTipMat]);

  const buildWarrior = (spec: DuelFighterSpec): SculptedFighterRig => {
    const root = new THREE.Group();
    const isTroy = spec.faction === 'troy';
    const isHero = spec.role === 'hero';
    const clothMat = isTroy ? params.troyClothMat : params.achaeanClothMat;
    const armorMat = isHero ? forgedGoldMat : isTroy ? troyBronzeMat : achaeanBronzeMat;
    const shieldMat = isTroy ? params.troyShieldMat : params.achaeanShieldMat;

    // === LOWER BODY: ATHLETIC WIDE FIGHTING LUNGE WITH SCULPTED GREAVES ===
    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.016, 0.072, 0.004);
    const lThigh = new THREE.Mesh(thighGeo, params.skinMat);
    lThigh.position.set(0, -0.015, 0.010);
    lThigh.rotation.x = -0.52;
    leftLeg.add(lThigh);
    const lGreave = new THREE.Mesh(greaveGeo, armorMat);
    lGreave.position.set(0, -0.066, 0.024);
    lGreave.rotation.x = 0.06;
    leftLeg.add(lGreave);
    const lFoot = new THREE.Mesh(footGeo, params.leatherMat);
    lFoot.rotation.x = Math.PI / 2;
    lFoot.position.set(0, -0.068, 0.029);
    leftLeg.add(lFoot);
    root.add(leftLeg);

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.017, 0.072, -0.004);
    const rThigh = new THREE.Mesh(thighGeo, params.skinMat);
    rThigh.position.set(0, -0.017, -0.012);
    rThigh.rotation.x = 0.48;
    rightLeg.add(rThigh);
    const rGreave = new THREE.Mesh(greaveGeo, armorMat);
    rGreave.position.set(0, -0.066, -0.027);
    rGreave.rotation.x = 0.24;
    rightLeg.add(rGreave);
    const rFoot = new THREE.Mesh(footGeo, params.leatherMat);
    rFoot.rotation.x = Math.PI / 2;
    rFoot.position.set(0, -0.068, -0.029);
    rightLeg.add(rFoot);
    root.add(rightLeg);

    // Layered pleated pteruges skirt + bronze waist belt
    const skirt = new THREE.Mesh(skirtGeo, clothMat);
    skirt.position.set(0, 0.056, 0);
    root.add(skirt);

    const belt = new THREE.Mesh(beltGeo, params.leatherMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.set(0, 0.081, 0);
    root.add(belt);

    // === ARTICULATED SCULPTED UPPER BODY ===
    const upperBody = new THREE.Group();
    upperBody.position.set(0, 0.080, 0);
    root.add(upperBody);

    const cuirass = new THREE.Mesh(cuirassGeo, armorMat);
    cuirass.scale.set(1.16, 1.0, 0.84);
    cuirass.castShadow = true;
    upperBody.add(cuirass);

    // Sculpted bronze shoulder pauldrons
    for (const sx of [-0.027, 0.027]) {
      const pauldron = new THREE.Mesh(shoulderGeo, armorMat);
      pauldron.scale.set(1.05, 0.85, 1.0);
      pauldron.position.set(sx, 0.046, 0);
      upperBody.add(pauldron);
    }

    // Rippling 3D battle cloak for heroes & swordsmen
    let cape: THREE.Mesh | undefined;
    if (isHero || spec.role === 'swordsman') {
      cape = new THREE.Mesh(capeGeo, clothMat);
      cape.position.set(0, 0.012, -0.020);
      cape.rotation.x = 0.26;
      if (!isHero) cape.scale.set(0.76, 0.74, 1);
      upperBody.add(cape);
    }

    // Sculpted neck, head & Corinthian Bronze Helmet with nasal + cheek guards + curved crest
    const neck = new THREE.Mesh(neckGeo, params.skinMat);
    neck.position.set(0, 0.056, 0);
    upperBody.add(neck);

    const head = new THREE.Mesh(headGeo, params.skinMat);
    head.position.set(0, 0.070, 0.002);
    upperBody.add(head);

    const helmet = new THREE.Mesh(helmetCrownGeo, armorMat);
    helmet.position.set(0, 0.059, -0.001);
    upperBody.add(helmet);

    for (const cx of [-0.010, 0.010]) {
      const guard = new THREE.Mesh(cheekGeo, armorMat);
      guard.position.set(cx, 0.066, 0.009);
      guard.rotation.y = cx > 0 ? -0.35 : 0.35;
      upperBody.add(guard);
    }
    const nasal = new THREE.Mesh(nasalGeo, armorMat);
    nasal.position.set(0, 0.069, 0.014);
    upperBody.add(nasal);

    const crest = new THREE.Mesh(crestGeo, isHero ? forgedGoldMat : clothMat);
    crest.rotation.y = isHero ? 0 : Math.PI / 2;
    crest.position.set(0, 0.092, -0.003);
    if (isHero) crest.scale.setScalar(1.26);
    upperBody.add(crest);

    // === ARTICULATED LEFT ARM (CONCAVE ASPIS SHIELD OR RECURVE BOW) ===
    const shieldArm = new THREE.Group();
    shieldArm.position.set(-0.030, 0.044, 0.004);
    upperBody.add(shieldArm);

    const lUpper = new THREE.Mesh(upperArmGeo, params.skinMat);
    lUpper.position.set(-0.004, -0.015, 0.009);
    lUpper.rotation.x = -0.58;
    lUpper.rotation.z = -0.18;
    shieldArm.add(lUpper);

    const lFore = new THREE.Mesh(forearmGeo, armorMat);
    lFore.position.set(-0.006, -0.023, 0.027);
    lFore.rotation.x = -1.28;
    shieldArm.add(lFore);

    const lHand = new THREE.Mesh(handGeo, params.skinMat);
    lHand.position.set(-0.006, -0.022, 0.039);
    shieldArm.add(lHand);

    if (spec.weapon === 'bow') {
      const bowGroup = new THREE.Group();
      bowGroup.position.set(-0.002, -0.016, 0.045);
      bowGroup.rotation.x = 0.78;
      const bowArc = new THREE.Mesh(bowArcGeo, params.woodShaftMat);
      bowGroup.add(bowArc);
      const bowStr = new THREE.Mesh(bowStringGeo, params.leatherMat);
      bowStr.position.set(0, 0, -0.006);
      bowGroup.add(bowStr);
      const arrow = new THREE.Mesh(bowArrowGeo, params.woodShaftMat);
      arrow.rotation.x = Math.PI / 2;
      arrow.position.set(0.004, 0.0, 0.022);
      bowGroup.add(arrow);
      const tip = new THREE.Mesh(spearHeadGeo, params.fireTipMat);
      tip.rotation.x = Math.PI / 2;
      tip.scale.setScalar(0.55);
      tip.position.set(0.004, 0.0, 0.064);
      bowGroup.add(tip);
      shieldArm.add(bowGroup);
    } else {
      // Concave domed Hoplite Aspis Shield with painted emblem face + raised bronze rim
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.012, -0.018, 0.038);
      shieldGroup.rotation.y = -0.22;

      const dish = new THREE.Mesh(shieldDishGeo, armorMat);
      dish.rotation.x = Math.PI / 2;
      dish.castShadow = true;
      shieldGroup.add(dish);

      const face = new THREE.Mesh(shieldFaceGeo, shieldMat);
      face.position.z = 0.0085;
      shieldGroup.add(face);

      const rim = new THREE.Mesh(shieldRimGeo, armorMat);
      rim.position.z = 0.001;
      shieldGroup.add(rim);
      shieldArm.add(shieldGroup);
    }

    // === ARTICULATED RIGHT ARM (SCULPTED LEAF XIPHOS SWORD OR FLUTED DORY SPEAR) ===
    const weaponArm = new THREE.Group();
    weaponArm.position.set(0.030, 0.044, 0.004);
    upperBody.add(weaponArm);

    const rUpper = new THREE.Mesh(upperArmGeo, params.skinMat);
    rUpper.position.set(0.004, -0.014, 0.009);
    rUpper.rotation.x = -0.68;
    rUpper.rotation.z = 0.16;
    weaponArm.add(rUpper);

    const rFore = new THREE.Mesh(forearmGeo, armorMat);
    rFore.position.set(0.006, -0.020, 0.029);
    rFore.rotation.x = -1.35;
    weaponArm.add(rFore);

    const rHand = new THREE.Mesh(handGeo, params.skinMat);
    rHand.position.set(0.006, -0.018, 0.042);
    weaponArm.add(rHand);

    if (spec.weapon === 'sword') {
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0.006, -0.018, 0.043);
      swordGroup.rotation.x = 0.42;

      const grip = new THREE.Mesh(swordGripGeo, params.leatherMat);
      swordGroup.add(grip);
      const pommel = new THREE.Mesh(swordPommelGeo, forgedGoldMat);
      pommel.position.set(0, -0.013, 0);
      swordGroup.add(pommel);
      const guard = new THREE.Mesh(swordGuardGeo, forgedGoldMat);
      guard.position.set(0, 0.013, 0);
      swordGroup.add(guard);
      const blade = new THREE.Mesh(swordBladeGeo, params.steelMat);
      blade.position.set(0, 0.015, 0);
      swordGroup.add(blade);
      weaponArm.add(swordGroup);
    } else if (spec.weapon === 'spear') {
      const spearGroup = new THREE.Group();
      spearGroup.position.set(0.008, -0.016, 0.037);
      spearGroup.rotation.x = 1.18;
      const shaft = new THREE.Mesh(spearShaftGeo, params.woodShaftMat);
      shaft.position.set(0, 0.015, 0);
      spearGroup.add(shaft);
      const tip = new THREE.Mesh(spearHeadGeo, params.steelMat);
      tip.position.set(0, 0.138, 0);
      spearGroup.add(tip);
      const butt = new THREE.Mesh(spearButtGeo, isTroy ? troyBronzeMat : achaeanBronzeMat);
      butt.rotation.x = Math.PI;
      butt.position.set(0, -0.105, 0);
      spearGroup.add(butt);
      weaponArm.add(spearGroup);
    }

    root.scale.setScalar(spec.scale);
    applySculptedShadowFlags(root, shadowExcludeMats);
    return {
      spec,
      root,
      upperBody,
      weaponArm,
      shieldArm,
      cape,
      baseX: spec.x,
      baseY: 0,
      baseZ: spec.z,
      fwdX: Math.sin(spec.rotationY),
      fwdZ: Math.cos(spec.rotationY),
    };
  };

  return {
    buildWarrior,
    shieldDishGeo,
    spearShaftGeo,
    disposables,
  };
}

/**
 * Builds the completely redesigned museum-sculpted Wooden Trojan Horse:
 * - Lathe-sculpted planked equine barrel body with tapered chest & muscular hindquarters
 * - Beveled ExtrudeGeometry arched classical Greek neck & sculpted equine head (no boxy blocks!)
 * - Layered carved wooden mane plates, pointed ears, bronze bit/bridle & dangling reins
 * - Ajar belly trapdoor with a tiny helmeted Achaean warrior peeking out + rope ladder
 * - Articulated tapered timber legs with knee joints & heavy iron-rimmed 8-spoke siege wheels
 */
export function buildSculptedTrojanHorse(
  plankMat: THREE.Material,
  darkTimberMat: THREE.Material,
  ironBandMat: THREE.Material,
  brassMat: THREE.Material,
  ropeMat: THREE.Material,
  achaeanClothMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const horse = new THREE.Group();

  // 1. Heavy timber siege rolling sled with beveled corner brackets & 4 iron-rimmed spoked wheels
  const wheelRadius = 0.058;
  const platformY = wheelRadius + 0.014;

  const platform = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.45, 0.028, 0.25)),
    darkTimberMat,
  );
  platform.position.set(0, platformY, 0);
  platform.castShadow = true;
  platform.receiveShadow = true;
  horse.add(platform);

  // Side timber trim beams on the siege platform
  const sideBeamGeo = trackGeo(new THREE.BoxGeometry(0.47, 0.018, 0.016));
  for (const sz of [-0.128, 0.128]) {
    const beam = new THREE.Mesh(sideBeamGeo, plankMat);
    beam.position.set(0, platformY + 0.014, sz);
    horse.add(beam);
  }

  const axleGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.30, 8));
  const wheelTireGeo = trackGeo(new THREE.TorusGeometry(wheelRadius, 0.0085, 8, 18));
  const wheelInnerRimGeo = trackGeo(new THREE.TorusGeometry(wheelRadius - 0.008, 0.007, 6, 16));
  const wheelHubGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.030, 10));
  const spokeGeo = trackGeo(new THREE.BoxGeometry(wheelRadius * 1.72, 0.0075, 0.0075));

  for (const ax of [-0.145, 0.145]) {
    const axle = new THREE.Mesh(axleGeo, ironBandMat);
    axle.rotation.x = Math.PI / 2;
    axle.position.set(ax, wheelRadius, 0);
    horse.add(axle);

    for (const wz of [-0.136, 0.136]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(ax, wheelRadius, wz);
      wheelGroup.add(new THREE.Mesh(wheelTireGeo, ironBandMat));
      wheelGroup.add(new THREE.Mesh(wheelInnerRimGeo, darkTimberMat));
      const hub = new THREE.Mesh(wheelHubGeo, brassMat);
      hub.rotation.x = Math.PI / 2;
      wheelGroup.add(hub);
      for (const rot of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
        const sp = new THREE.Mesh(spokeGeo, plankMat);
        sp.rotation.z = rot;
        wheelGroup.add(sp);
      }
      horse.add(wheelGroup);
    }
  }

  // 2. Sculpted articulated timber legs (tapered upper thigh/shoulder -> timber knee joint -> lower cannon -> hoof)
  const upperLegGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.024, 0.115, 8));
  const kneeJointGeo = trackGeo(new THREE.SphereGeometry(0.025, 8, 6));
  const lowerLegGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.020, 0.105, 8));
  const hoofGeo = trackGeo(new THREE.CylinderGeometry(0.023, 0.030, 0.028, 8));

  const legSpecs: Array<[number, number, number]> = [
    [-0.135, -0.068, -0.10],
    [-0.135, 0.068, -0.10],
    [0.132, -0.068, 0.11],
    [0.132, 0.068, 0.11],
  ];
  for (const [lx, lz, tiltZ] of legSpecs) {
    const legGroup = new THREE.Group();
    legGroup.position.set(lx, platformY + 0.014, lz);

    const hoof = new THREE.Mesh(hoofGeo, darkTimberMat);
    hoof.position.set(tiltZ * 0.12, 0.014, 0);
    legGroup.add(hoof);

    const lower = new THREE.Mesh(lowerLegGeo, plankMat);
    lower.position.set(tiltZ * 0.06, 0.068, 0);
    lower.rotation.z = tiltZ * 0.5;
    lower.castShadow = true;
    legGroup.add(lower);

    const knee = new THREE.Mesh(kneeJointGeo, darkTimberMat);
    knee.position.set(tiltZ * 0.02, 0.116, 0);
    legGroup.add(knee);

    const upper = new THREE.Mesh(upperLegGeo, plankMat);
    upper.position.set(-tiltZ * 0.03, 0.168, 0);
    upper.rotation.z = -tiltZ * 0.45;
    upper.castShadow = true;
    legGroup.add(upper);

    horse.add(legGroup);
  }

  // Diagonal timber truss cross-braces between legs
  const braceGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.016, 0.018));
  for (const bz of [-0.068, 0.068]) {
    const brace = new THREE.Mesh(braceGeo, darkTimberMat);
    brace.position.set(0, platformY + 0.095, bz);
    horse.add(brace);
  }

  // 3. Lathe-sculpted planked equine torso (broad chest, contoured barrel belly, muscular rump)
  const torsoY = platformY + 0.258;
  const torsoProfile = [
    new THREE.Vector2(0.001, -0.225),
    new THREE.Vector2(0.066, -0.205), // curved haunch rear
    new THREE.Vector2(0.102, -0.145), // muscular rump
    new THREE.Vector2(0.108, -0.040), // deep planked belly
    new THREE.Vector2(0.100, 0.055),  // waist ribcage
    new THREE.Vector2(0.112, 0.140),  // proud equine chest
    new THREE.Vector2(0.072, 0.205),
    new THREE.Vector2(0.001, 0.225),
  ];
  const torsoGeo = trackGeo(new THREE.LatheGeometry(torsoProfile, 16));
  const torso = new THREE.Mesh(torsoGeo, plankMat);
  torso.rotation.z = -Math.PI / 2;
  torso.scale.set(1.06, 1.0, 0.90);
  torso.position.set(0, torsoY, 0);
  torso.castShadow = true;
  horse.add(torso);

  // Forged iron barrel straps wrapping the timber torso
  const bandGeo = trackGeo(new THREE.TorusGeometry(0.104, 0.008, 6, 18));
  for (const [bx, sc] of [
    [-0.12, 0.98],
    [0.0, 1.02],
    [0.115, 1.01],
  ]) {
    const band = new THREE.Mesh(bandGeo, ironBandMat);
    band.rotation.y = Math.PI / 2;
    band.scale.set(0.90 * sc, 1.06 * sc, 1.0);
    band.position.set(bx, torsoY, 0);
    horse.add(band);
  }

  // Secret ajar belly hatch + tiny Achaean scout helmet peeking out + dangling rope ladder
  const hatchFrame = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.092, 0.070, 0.018)),
    ironBandMat,
  );
  hatchFrame.position.set(-0.005, torsoY - 0.008, 0.090);
  horse.add(hatchFrame);

  // Tiny helmeted Achaean scout peeking out of the dark hatch interior!
  const scoutHelm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.017, 8, 6)), brassMat);
  scoutHelm.position.set(-0.005, torsoY - 0.006, 0.096);
  horse.add(scoutHelm);
  const scoutCrest = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.018, 0.004, 5, 8, Math.PI * 0.9)),
    achaeanClothMat,
  );
  scoutCrest.rotation.y = Math.PI / 2;
  scoutCrest.position.set(-0.005, torsoY + 0.010, 0.096);
  horse.add(scoutCrest);

  const hatchDoor = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.080, 0.060, 0.012)),
    darkTimberMat,
  );
  hatchDoor.position.set(-0.005, torsoY - 0.050, 0.116);
  hatchDoor.rotation.x = 0.88;
  horse.add(hatchDoor);

  const ropeRailGeo = trackGeo(new THREE.CylinderGeometry(0.0028, 0.0028, 0.16, 5));
  for (const rx of [-0.020, 0.014]) {
    const rRail = new THREE.Mesh(ropeRailGeo, ropeMat);
    rRail.position.set(rx, torsoY - 0.112, 0.115);
    horse.add(rRail);
  }
  const rungGeo = trackGeo(new THREE.BoxGeometry(0.044, 0.005, 0.005));
  for (let r = 0; r < 5; r++) {
    const rung = new THREE.Mesh(rungGeo, darkTimberMat);
    rung.position.set(-0.003, torsoY - 0.056 - r * 0.028, 0.115);
    horse.add(rung);
  }

  // 4. SCULPTED CLASSICAL GREEK ARCHED NECK & EQUINE HEAD (ExtrudeGeometry silhouette seamlessly joined into chest)
  const neckHeadShape = new THREE.Shape();
  neckHeadShape.moveTo(-0.088, -0.036);                        // deep rear wither join inside barrel
  neckHeadShape.quadraticCurveTo(-0.048, 0.140, 0.028, 0.254); // graceful arched mane crest
  neckHeadShape.lineTo(0.082, 0.258);                          // poll behind ears
  neckHeadShape.quadraticCurveTo(0.138, 0.228, 0.184, 0.156);  // classical sloped forehead & nose bridge
  neckHeadShape.quadraticCurveTo(0.192, 0.134, 0.170, 0.120);  // sculpted equine muzzle tip
  neckHeadShape.lineTo(0.132, 0.132);                          // lower lip & chin groove
  neckHeadShape.quadraticCurveTo(0.094, 0.166, 0.082, 0.154);  // prominent rounded cheek jowl
  neckHeadShape.quadraticCurveTo(0.062, 0.064, 0.036, -0.036); // tapered throatlatch tucked seamlessly into chest
  neckHeadShape.closePath();

  const neckHeadGeo = trackGeo(
    new THREE.ExtrudeGeometry(neckHeadShape, {
      depth: 0.072,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.011,
      bevelSegments: 3,
    }),
  );
  neckHeadGeo.translate(0, 0, -0.036);

  const neckHead = new THREE.Mesh(neckHeadGeo, plankMat);
  neckHead.position.set(0.162, torsoY + 0.024, 0);
  neckHead.castShadow = true;
  horse.add(neckHead);

  // Layered carved wooden mane plates standing proud along the arched dorsal crest of the neck
  const manePlateGeo = trackGeo(new THREE.BoxGeometry(0.042, 0.024, 0.028));
  for (let m = 0; m < 7; m++) {
    const t = m / 6;
    const mx = 0.092 + t * 0.088;
    const my = torsoY + 0.062 + t * 0.224;
    const plate = new THREE.Mesh(manePlateGeo, darkTimberMat);
    plate.position.set(mx, my, 0);
    plate.rotation.z = -0.44 - t * 0.26;
    horse.add(plate);
  }

  // Sculpted pointed wooden ears, carved eyes, nostrils & gleaming bronze bridle rings
  const earGeo = trackGeo(new THREE.ConeGeometry(0.016, 0.056, 6));
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.0095, 7, 6));
  const nostrilGeo = trackGeo(new THREE.SphereGeometry(0.006, 5, 5));
  const cheekRingGeo = trackGeo(new THREE.TorusGeometry(0.015, 0.0038, 6, 12));
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, darkTimberMat);
    ear.position.set(0.222, torsoY + 0.296, side * 0.028);
    ear.rotation.z = -0.14;
    ear.rotation.x = side * 0.20;
    horse.add(ear);

    const eye = new THREE.Mesh(eyeGeo, ironBandMat);
    eye.position.set(0.264, torsoY + 0.236, side * 0.050);
    horse.add(eye);

    const nostril = new THREE.Mesh(nostrilGeo, ironBandMat);
    nostril.position.set(0.334, torsoY + 0.168, side * 0.046);
    horse.add(nostril);

    const ring = new THREE.Mesh(cheekRingGeo, brassMat);
    ring.position.set(0.312, torsoY + 0.166, side * 0.052);
    horse.add(ring);
  }

  const bridleStrap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.018, 0.058, 0.106)),
    ironBandMat,
  );
  bridleStrap.position.set(0.312, torsoY + 0.172, 0);
  bridleStrap.rotation.z = -0.58;
  horse.add(bridleStrap);

  const cheekStrap = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.095, 0.012, 0.104)),
    ironBandMat,
  );
  cheekStrap.position.set(0.275, torsoY + 0.204, 0);
  cheekStrap.rotation.z = -0.62;
  horse.add(cheekStrap);

  // 5. Flowing sculpted curved timber tail (TubeGeometry) at the hindquarters
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.205, torsoY + 0.025, 0),
    new THREE.Vector3(-0.252, torsoY - 0.020, 0),
    new THREE.Vector3(-0.268, torsoY - 0.115, 0),
    new THREE.Vector3(-0.246, torsoY - 0.178, 0),
  ]);
  const tail = new THREE.Mesh(
    trackGeo(new THREE.TubeGeometry(tailCurve, 12, 0.020, 7, false)),
    darkTimberMat,
  );
  horse.add(tail);

  // Tow-rope coil resting on the front of the wheeled sled
  const towCoil = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.032, 0.008, 6, 14)),
    ropeMat,
  );
  towCoil.rotation.x = Math.PI / 2;
  towCoil.position.set(0.19, platformY + 0.02, 0.06);
  horse.add(towCoil);

  applySculptedShadowFlags(horse);
  return horse;
}

/**
 * Builds a museum-sculpted bronze Trojan War Chariot drawn by two organic galloping war horses
 * (curved necks, sculpted equine heads, plumes, jointed legs, tails) with an articulated charioteer.
 */
export function buildSculptedWarChariot(
  bronzeMat: THREE.Material,
  darkWoodMat: THREE.Material,
  horseMat: THREE.Material,
  troyClothMat: THREE.Material,
  skinMat: THREE.Material,
  steelMat: THREE.Material,
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T,
): THREE.Group {
  const group = new THREE.Group();

  // Curved embossed bronze chariot cab + arched side rails + 8-spoke bronze wheels
  const cab = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.058, 0.052, 0.078, 12, 1, true, -Math.PI * 0.65, Math.PI * 1.3)),
    bronzeMat,
  );
  cab.position.set(-0.085, 0.078, 0);
  cab.rotation.y = Math.PI / 2;
  group.add(cab);

  const cabRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.058, 0.0045, 6, 14, Math.PI * 1.3)),
    bronzeMat,
  );
  cabRim.rotation.x = Math.PI / 2;
  cabRim.rotation.z = -Math.PI * 0.65;
  cabRim.position.set(-0.085, 0.118, 0);
  group.add(cabRim);

  const floor = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.095, 0.012, 0.104)), darkWoodMat);
  floor.position.set(-0.085, 0.042, 0);
  group.add(floor);

  const wheelGeo = trackGeo(new THREE.TorusGeometry(0.043, 0.0072, 6, 14));
  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.080, 0.0048, 0.0048));
  const hubGeo = trackGeo(new THREE.CylinderGeometry(0.010, 0.010, 0.018, 8));
  for (const wz of [-0.066, 0.066]) {
    const wg = new THREE.Group();
    wg.position.set(-0.085, 0.043, wz);
    wg.add(new THREE.Mesh(wheelGeo, bronzeMat));
    const hub = new THREE.Mesh(hubGeo, bronzeMat);
    hub.rotation.x = Math.PI / 2;
    wg.add(hub);
    for (const rot of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
      const sp = new THREE.Mesh(spokeGeo, bronzeMat);
      sp.rotation.z = rot;
      wg.add(sp);
    }
    group.add(wg);
  }

  // Curved timber draft pole & bronze yoke crossbar
  const poleCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, 0.044, 0),
    new THREE.Vector3(0.06, 0.058, 0),
    new THREE.Vector3(0.16, 0.092, 0),
  ]);
  const pole = new THREE.Mesh(trackGeo(new THREE.TubeGeometry(poleCurve, 10, 0.0048, 6, false)), darkWoodMat);
  group.add(pole);

  const yokeBar = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.0042, 0.0042, 0.115, 6)), bronzeMat);
  yokeBar.rotation.x = Math.PI / 2;
  yokeBar.position.set(0.155, 0.092, 0);
  group.add(yokeBar);

  // Two sculpted organic galloping war horses (Lathe torso + Tube arched neck + Extrude head + 2-joint legs!)
  const steedBodyProfile = [
    new THREE.Vector2(0.001, -0.056),
    new THREE.Vector2(0.022, -0.042),
    new THREE.Vector2(0.025, -0.010),
    new THREE.Vector2(0.022, 0.018),
    new THREE.Vector2(0.026, 0.042),
    new THREE.Vector2(0.001, 0.056),
  ];
  const steedBodyGeo = trackGeo(new THREE.LatheGeometry(steedBodyProfile, 12));

  const steedNeckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.036, 0.012, 0),
    new THREE.Vector3(0.056, 0.040, 0),
    new THREE.Vector3(0.068, 0.062, 0),
  ]);
  const steedNeckGeo = trackGeo(new THREE.TubeGeometry(steedNeckCurve, 8, 0.013, 7, false));

  const steedHeadShape = new THREE.Shape();
  steedHeadShape.moveTo(0, 0.014);
  steedHeadShape.lineTo(0.036, 0.004);
  steedHeadShape.lineTo(0.038, -0.006);
  steedHeadShape.lineTo(0.006, -0.012);
  steedHeadShape.closePath();
  const steedHeadGeo = trackGeo(
    new THREE.ExtrudeGeometry(steedHeadShape, {
      depth: 0.014,
      bevelEnabled: true,
      bevelThickness: 0.003,
      bevelSize: 0.002,
      bevelSegments: 2,
    }),
  );
  steedHeadGeo.translate(0, 0, -0.007);

  const steedTailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.050, 0.010, 0),
    new THREE.Vector3(-0.072, -0.002, 0),
    new THREE.Vector3(-0.084, -0.028, 0),
  ]);
  const steedTailGeo = trackGeo(new THREE.TubeGeometry(steedTailCurve, 7, 0.0065, 5, false));
  const steedUpperLegGeo = trackGeo(new THREE.CapsuleGeometry(0.0058, 0.022, 3, 5));
  const steedLowerLegGeo = trackGeo(new THREE.CapsuleGeometry(0.0042, 0.024, 3, 5));
  const steedManeGeo = trackGeo(new THREE.BoxGeometry(0.010, 0.048, 0.008));
  const steedEarGeo = trackGeo(new THREE.ConeGeometry(0.0038, 0.014, 5));
  const plumeGeo = trackGeo(new THREE.ConeGeometry(0.007, 0.022, 6));
  const reinGeo = trackGeo(new THREE.CylinderGeometry(0.0016, 0.0016, 0.23, 4));

  for (const hz of [-0.046, 0.046]) {
    const steed = new THREE.Group();
    steed.position.set(0.148, 0.070, hz);

    const body = new THREE.Mesh(steedBodyGeo, horseMat);
    body.rotation.z = -Math.PI / 2;
    steed.add(body);

    const neck = new THREE.Mesh(steedNeckGeo, horseMat);
    steed.add(neck);

    const mane = new THREE.Mesh(steedManeGeo, darkWoodMat);
    mane.position.set(0.044, 0.040, 0);
    mane.rotation.z = -0.52;
    steed.add(mane);

    const head = new THREE.Mesh(steedHeadGeo, horseMat);
    head.position.set(0.062, 0.058, 0);
    head.rotation.z = -0.45;
    steed.add(head);

    for (const ez of [-0.006, 0.006]) {
      const ear = new THREE.Mesh(steedEarGeo, horseMat);
      ear.position.set(0.062, 0.074, ez);
      ear.rotation.z = -0.15;
      steed.add(ear);
    }

    // Crimson Trojan war-horse crest plume between the ears
    const plume = new THREE.Mesh(plumeGeo, troyClothMat);
    plume.position.set(0.068, 0.078, 0);
    plume.rotation.z = 0.25;
    steed.add(plume);

    // Bronze chest harness strap
    const harness = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(0.024, 0.0032, 5, 10)), bronzeMat);
    harness.rotation.y = Math.PI / 2;
    harness.position.set(0.034, 0.002, 0);
    steed.add(harness);

    steed.add(new THREE.Mesh(steedTailGeo, darkWoodMat));

    // Jointed galloping forelegs & hindlegs
    const legs: Array<[number, number, number, number]> = [
      [0.032, -0.011, -0.58, 0.25],
      [0.028, 0.011, -0.22, -0.15],
      [-0.032, -0.011, 0.45, -0.25],
      [-0.028, 0.011, 0.18, 0.12],
    ];
    for (const [lx, lz, uTilt, lTilt] of legs) {
      const up = new THREE.Mesh(steedUpperLegGeo, horseMat);
      up.position.set(lx, -0.020, lz);
      up.rotation.z = uTilt;
      steed.add(up);
      const lo = new THREE.Mesh(steedLowerLegGeo, horseMat);
      lo.position.set(lx - Math.sin(uTilt) * 0.022, -0.046, lz);
      lo.rotation.z = lTilt;
      steed.add(lo);
    }
    group.add(steed);

    const rein = new THREE.Mesh(reinGeo, darkWoodMat);
    rein.rotation.z = Math.PI / 2 + 0.08;
    rein.position.set(0.065, 0.114, hz * 0.72);
    group.add(rein);
  }

  // Sculpted Trojan charioteer with muscled bronze cuirass, Corinthian helmet, billowing crimson cloak & spear
  const chest = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.021, 0.015, 0.048, 9)), bronzeMat);
  chest.position.set(-0.088, 0.112, 0);
  chest.scale.set(0.86, 1, 1.15);
  group.add(chest);

  const head = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.013, 8, 6)), skinMat);
  head.position.set(-0.088, 0.148, 0);
  group.add(head);

  const helm = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.0158, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.68)),
    bronzeMat,
  );
  helm.position.set(-0.088, 0.152, 0);
  group.add(helm);

  const crest = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.019, 0.005, 5, 10, Math.PI * 0.95)),
    troyClothMat,
  );
  crest.position.set(-0.092, 0.166, 0);
  group.add(crest);

  const cape = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.052, 0.078)), troyClothMat);
  cape.position.set(-0.120, 0.106, 0);
  cape.rotation.y = Math.PI / 2;
  cape.rotation.z = -0.45;
  group.add(cape);

  const armGeo = trackGeo(new THREE.CapsuleGeometry(0.0052, 0.030, 4, 6));
  const reinArm = new THREE.Mesh(armGeo, skinMat);
  reinArm.position.set(-0.064, 0.120, -0.022);
  reinArm.rotation.z = Math.PI / 2 - 0.22;
  group.add(reinArm);

  const spearArm = new THREE.Mesh(armGeo, skinMat);
  spearArm.position.set(-0.072, 0.136, 0.024);
  spearArm.rotation.z = -0.68;
  group.add(spearArm);

  const chariotSpear = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.0026, 0.0026, 0.21, 5)),
    darkWoodMat,
  );
  chariotSpear.position.set(-0.036, 0.158, 0.028);
  chariotSpear.rotation.z = -1.16;
  group.add(chariotSpear);

  const chariotSpearTip = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.0065, 0.026, 4)), steelMat);
  chariotSpearTip.position.set(0.062, 0.200, 0.028);
  chariotSpearTip.rotation.z = -1.16;
  group.add(chariotSpearTip);

  applySculptedShadowFlags(group);
  return group;
}
