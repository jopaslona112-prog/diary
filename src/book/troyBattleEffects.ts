import * as THREE from 'three';
import { TROY_DIORAMA_PLACEMENT, evaluateTroyTerrainY } from './troyDioramaMath';
import {
  BURNING_WRECK_SPECS,
  evaluateArrowArc,
  evaluateMeleeDuelKinematics,
  evaluateSmokePlumeParticle,
  generateArrowVolleySpecs,
  generateBattlefieldCombatants,
  type ClashPointSpec,
  type FlamingArrowSpec,
} from './troyBattleEffectsMath';
import {
  evaluateBattleSparkParticle,
  generateBattleSparkSpecs,
} from './troySparkParticlesMath';
import {
  createSculptedWarriorLibrary,
  type SculptedFighterRig,
} from './troySculptedModels';
import {
  WARRIOR_SHADOW_MOOD_STYLE,
  evaluateWarriorProjectedShadow,
  type BookShadowMood,
} from './troyWarriorShadowMath';

export interface TroyBattleEffectsRig {
  group: THREE.Group;
  update: (elapsedSec: number) => void;
  setMood: (mood: 'lamp' | 'daylight' | 'twilight') => void;
  disposables: Array<{ dispose: () => void }>;
}

interface SmokePuffRuntime {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  originX: number;
  originY: number;
  originZ: number;
  seed: number;
  maxRise: number;
  baseScale: number;
  windX: number;
  windZ: number;
}

interface ClashFlashRuntime {
  spec: ClashPointSpec;
  originY: number;
  flash: THREE.Sprite;
  flashMat: THREE.SpriteMaterial;
}

interface FlamingArrowRuntime {
  spec: FlamingArrowSpec;
  group: THREE.Group;
}

interface DustPuffRuntime {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
  phase: number;
  baseScale: number;
}

interface EmberParticle {
  x0: number;
  y0: number;
  z0: number;
  phase: number;
  speed: number;
  driftX: number;
  driftZ: number;
}

const _arrowDir = new THREE.Vector3();
const _arrowUp = new THREE.Vector3(0, 1, 0);
const _sparkDir = new THREE.Vector3();
const _sparkDummy = new THREE.Object3D();
const _sparkColor = new THREE.Color();
const _shadowNormal = new THREE.Vector3();
const _shadowTiltQuat = new THREE.Quaternion();
const _shadowYawQuat = new THREE.Quaternion();
const _shadowQuat = new THREE.Quaternion();
const _shadowPos = new THREE.Vector3();
const _shadowScale = new THREE.Vector3();
const _shadowMatrix = new THREE.Matrix4();

/**
 * Generates a soft billowing cloud puff sprite texture (used for battlefield smoke & dust haze).
 */
function createCloudPuffTexture(rgb: [number, number, number]): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const [r, g, b] = rgb;

  // Layered off-center soft radial lobes for an organic painterly smoke/dust silhouette
  const lobes: Array<[number, number, number, number]> = [
    [48, 48, 38, 0.72],
    [36, 44, 26, 0.52],
    [60, 46, 25, 0.50],
    [46, 36, 24, 0.48],
    [52, 58, 22, 0.42],
  ];
  for (const [cx, cy, rad, alpha] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, rad * 0.08, cx, cy, rad);
    grad.addColorStop(0, `rgba(${r},${g},${b},${alpha})`);
    grad.addColorStop(0.55, `rgba(${r},${g},${b},${alpha * 0.45})`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a razor-bright incandescent steel-spark / fire-ember glow sprite texture.
 */
function createSparkStarTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 255, 236, 1.0)');
  grad.addColorStop(0.24, 'rgba(255, 214, 110, 0.92)');
  grad.addColorStop(0.58, 'rgba(255, 128, 34, 0.36)');
  grad.addColorStop(1.0, 'rgba(255, 80, 12, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle crisp 4-point steel spark glint
  ctx.strokeStyle = 'rgba(255, 250, 220, 0.85)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(c - 22, c);
  ctx.lineTo(c + 22, c);
  ctx.moveTo(c, c - 22);
  ctx.lineTo(c, c + 22);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft charred scorch-mark decal texture for beneath burning battlefield wreckage.
 */
function createScorchDecalTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, 6, c, c, c * 0.92);
  grad.addColorStop(0.0, 'rgba(24, 16, 12, 0.86)');
  grad.addColorStop(0.45, 'rgba(42, 26, 16, 0.62)');
  grad.addColorStop(0.75, 'rgba(68, 42, 24, 0.24)');
  grad.addColorStop(1.0, 'rgba(68, 42, 24, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a soft-penumbra directional cast shadow texture for a miniature Greek/Trojan warrior:
 * - Dense boot-contact ambient occlusion at y=0.18*H (maps to local z=-0.32, directly beneath the boots)
 * - Tapered humanoid torso, Aspis shield bulge & Corinthian helmet crest cast silhouette extending
 *   along canvas +Y (local +Z, directly away from the active book-spread key light).
 */
function createWarriorCastShadowTexture(): THREE.CanvasTexture {
  const w = 128;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const drawSoftEllipse = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    innerAlpha: number,
    midAlpha: number,
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(rx, ry);
    const grad = ctx.createRadialGradient(0, 0, 0.08, 0, 0, 1);
    grad.addColorStop(0.0, `rgba(255, 255, 255, ${innerAlpha})`);
    grad.addColorStop(0.55, `rgba(255, 255, 255, ${midAlpha})`);
    grad.addColorStop(0.84, `rgba(255, 255, 255, ${midAlpha * 0.34})`);
    grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  // 1. Crisp grounded stance boot-contact AO right beneath the warrior's wide lunge feet (y = 0.18*H)
  drawSoftEllipse(w * 0.50, h * 0.18, w * 0.36, h * 0.10, 0.98, 0.78);
  // 2. Athletic lunge legs & pleated leather war-skirt shadow bridge
  drawSoftEllipse(w * 0.44, h * 0.28, w * 0.16, h * 0.12, 0.82, 0.56);
  drawSoftEllipse(w * 0.56, h * 0.30, w * 0.16, h * 0.12, 0.82, 0.56);
  // 3. Broad bronze cuirass torso + domed hoplite Aspis shield silhouette lobe
  drawSoftEllipse(w * 0.50, h * 0.48, w * 0.34, h * 0.19, 0.84, 0.58);
  drawSoftEllipse(w * 0.32, h * 0.48, w * 0.22, h * 0.16, 0.72, 0.46);
  // 4. Corinthian bronze helmet & curved horsehair crest cast shadow
  drawSoftEllipse(w * 0.51, h * 0.69, w * 0.23, h * 0.13, 0.70, 0.44);
  // 5. Diagonal spear/sword cast shadow shaft tapering softly into atmospheric penumbra
  drawSoftEllipse(w * 0.60, h * 0.82, w * 0.14, h * 0.13, 0.46, 0.22);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}



/**
 * Creates the full living Battle of Troy combat & effects rig:
 * - 27 articulated miniature human fighters locked in synchronized close-quarters duels & volleys
 * - 12 real-time parabolic flaming arrows arcing continuously between Troy & Achaeans
 * - 7 steel-on-steel clash spark bursts synchronized to exact sword/spear impacts
 * - 2 smoldering battlefield wreckage fires with scorched craters & rising smoke plumes
 * - Watchtower & beachhead smoke plumes, low swirling battle dust haze, drifting glowing embers,
 *   and grounded battlefield debris (embedded arrows, fallen shields, broken spears).
 */
export function createTroyBattleEffects(params: {
  northRampartTopY: number;
  southRampartTopY: number;
  smokeSources: Array<{ x: number; y: number; z: number; maxRise: number; scale: number; count: number }>;
  bronzeMat: THREE.Material;
  goldMat: THREE.Material;
  skinMat: THREE.Material;
  troyClothMat: THREE.Material;
  achaeanClothMat: THREE.Material;
  troyShieldMat: THREE.Material;
  achaeanShieldMat: THREE.Material;
  darkTimberMat: THREE.Material;
  ironBandMat: THREE.Material;
  fireHaloMat: THREE.SpriteMaterial;
  flameMat: THREE.Material;
}): TroyBattleEffectsRig {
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

  const { width, depth } = TROY_DIORAMA_PLACEMENT;

  // === SHARED MATERIALS FOR REALISTIC FIGHTERS & EFFECTS ===
  const steelMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6e0d2,
      roughness: 0.24,
      metalness: 0.90,
      envMapIntensity: 1.0,
    }),
  );
  const leatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x4e301b,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const charredWoodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x221712,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );
  const fireTipMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd26a,
    }),
  );
  const emberCoalMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xff6b1c,
    }),
  );

  // === 1. MUSEUM-SCULPTED ARTICULATED MINIATURE HUMAN FIGHTERS IN SYNCHRONIZED COMBAT ===
  const warriorLib = createSculptedWarriorLibrary({
    bronzeMat: params.bronzeMat,
    goldMat: params.goldMat,
    steelMat,
    skinMat: params.skinMat,
    leatherMat,
    troyClothMat: params.troyClothMat,
    achaeanClothMat: params.achaeanClothMat,
    troyShieldMat: params.troyShieldMat,
    achaeanShieldMat: params.achaeanShieldMat,
    woodShaftMat: params.darkTimberMat,
    fireTipMat,
  });
  disposables.push(...warriorLib.disposables);

  const { fighters, clashPoints } = generateBattlefieldCombatants();
  const animatedFighters: SculptedFighterRig[] = [];

  for (const spec of fighters) {
    const rig = warriorLib.buildWarrior(spec);
    const groundY =
      spec.role === 'defender'
        ? (spec.z < 0 ? params.northRampartTopY : params.southRampartTopY) - 0.002
        : evaluateTroyTerrainY(spec.x, spec.z, width, depth) - 0.003;
    rig.baseY = groundY;
    rig.root.position.set(spec.x, groundY, spec.z);
    rig.root.rotation.y = spec.rotationY;
    group.add(rig.root);
    animatedFighters.push(rig);
  }

  // === 1b. DYNAMIC TERRAIN-CONFORMING CAST SHADOWS FOR ALL 27 MINIATURE WARRIORS (1 INSTANCED DRAW CALL) ===
  const warriorShadowTex = trackTex(createWarriorCastShadowTexture());
  const warriorShadowGeo = trackGeo(new THREE.PlaneGeometry(1, 1));
  warriorShadowGeo.rotateX(-Math.PI / 2);
  const initialShadowStyle = WARRIOR_SHADOW_MOOD_STYLE.lamp;
  const warriorShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: initialShadowStyle.colorHex,
      map: warriorShadowTex,
      transparent: true,
      opacity: initialShadowStyle.opacity,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const warriorShadowMesh = new THREE.InstancedMesh(
    warriorShadowGeo,
    warriorShadowMat,
    animatedFighters.length,
  );
  warriorShadowMesh.renderOrder = 1;
  warriorShadowMesh.frustumCulled = false;
  group.add(warriorShadowMesh);

  // === 2. 3D BATTLE-SPARK PARTICLE ENGINE (GPU POINTS + VELOCITY-ALIGNED STREAKS + IMPACT FLASHES) ===
  const sparkTex = trackTex(createSparkStarTexture());
  const SPARKS_PER_CLASH = 32;
  const STREAKS_PER_CLASH = 12;
  const sparkSpecs = generateBattleSparkSpecs(clashPoints, SPARKS_PER_CLASH);
  const sparkCount = sparkSpecs.length;
  const sparkGroundY = new Float32Array(sparkCount);
  for (let i = 0; i < sparkCount; i++) {
    sparkGroundY[i] = evaluateTroyTerrainY(sparkSpecs[i].originX, sparkSpecs[i].originZ, width, depth);
  }

  // Layer A: 224 GPU 3D spark particles with per-particle thermal cooling vertex colors & terrain bounce
  const sparkPositions = new Float32Array(sparkCount * 3);
  const sparkColors = new Float32Array(sparkCount * 3);
  const sparkPointsGeo = trackGeo(new THREE.BufferGeometry());
  sparkPointsGeo.setAttribute('position', new THREE.BufferAttribute(sparkPositions, 3));
  sparkPointsGeo.setAttribute('color', new THREE.BufferAttribute(sparkColors, 3));
  const sparkPointsMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.058,
      map: sparkTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.98,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  const sparkPoints = new THREE.Points(sparkPointsGeo, sparkPointsMat);
  sparkPoints.frustumCulled = false;
  group.add(sparkPoints);

  // Layer B: 84 velocity-aligned molten-steel streak shards (InstancedMesh) for razor-crisp spark trails
  const streakTotal = clashPoints.length * STREAKS_PER_CLASH;
  const streakGeo = trackGeo(new THREE.CylinderGeometry(0.0010, 0.0028, 0.044, 5));
  const streakMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.94,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const sparkStreakMesh = new THREE.InstancedMesh(streakGeo, streakMat, streakTotal);
  sparkStreakMesh.frustumCulled = false;
  // Initialize instanceColor buffer once so Three.js binds it before the first draw call
  for (let i = 0; i < streakTotal; i++) {
    sparkStreakMesh.setColorAt(i, _sparkColor.setRGB(1, 0.9, 0.5));
  }
  if (sparkStreakMesh.instanceColor) {
    sparkStreakMesh.instanceColor.needsUpdate = true;
  }
  group.add(sparkStreakMesh);

  // Layer C: Synchronized incandescent weapon-clash flash cores at every active melee duel
  const clashFlashes: ClashFlashRuntime[] = [];
  for (const cp of clashPoints) {
    const originY = evaluateTroyTerrainY(cp.x, cp.z, width, depth) + 0.118;
    const flashMat = trackMat(
      new THREE.SpriteMaterial({
        map: sparkTex,
        color: 0xfff4c8,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    const flash = new THREE.Sprite(flashMat);
    flash.position.set(cp.x, originY, cp.z);
    flash.scale.set(0.12, 0.12, 1);
    group.add(flash);
    clashFlashes.push({ spec: cp, originY, flash, flashMat });
  }

  // === 3. REAL-TIME PARABOLIC FLAMING ARROW VOLLEYS ===
  const arrowSpecs = generateArrowVolleySpecs();
  const arrowShaftGeo = trackGeo(new THREE.CylinderGeometry(0.0024, 0.0024, 0.125, 5));
  const arrowHeadGeo = trackGeo(new THREE.ConeGeometry(0.006, 0.022, 5));
  const arrowFletchGeo = trackGeo(new THREE.BoxGeometry(0.014, 0.022, 0.002));
  const arrowFlameMat = trackMat(
    new THREE.SpriteMaterial({
      map: sparkTex,
      color: 0xffa63e,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );

  const flamingArrows: FlamingArrowRuntime[] = [];
  for (const spec of arrowSpecs) {
    const ag = new THREE.Group();
    const shaft = new THREE.Mesh(arrowShaftGeo, params.darkTimberMat);
    ag.add(shaft);

    const head = new THREE.Mesh(arrowHeadGeo, fireTipMat);
    head.position.set(0, 0.068, 0);
    ag.add(head);

    const fletch = new THREE.Mesh(arrowFletchGeo, params.troyClothMat);
    fletch.position.set(0, -0.052, 0);
    ag.add(fletch);

    const flameHead = new THREE.Sprite(arrowFlameMat);
    flameHead.position.set(0, 0.068, 0);
    flameHead.scale.set(0.072, 0.072, 1);
    ag.add(flameHead);

    // Subtle trailing ember tail behind the flaming tip
    const flameTail = new THREE.Sprite(arrowFlameMat);
    flameTail.position.set(0, 0.024, 0);
    flameTail.scale.set(0.044, 0.044, 1);
    ag.add(flameTail);

    group.add(ag);
    flamingArrows.push({ spec, group: ag });
  }

  // === 4. SMOLDERING BATTLEFIELD WRECKAGE, SCORCH CRATERS & GROUNDED DEBRIS ===
  const scorchTex = trackTex(createScorchDecalTexture());
  const scorchMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: scorchTex,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
    }),
  );
  const scorchGeo = trackGeo(new THREE.PlaneGeometry(0.32, 0.32));
  const beamGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.018, 0.020));
  const brokenWheelGeo = trackGeo(new THREE.TorusGeometry(0.044, 0.008, 6, 12, Math.PI * 1.45));
  const coalGeo = trackGeo(new THREE.DodecahedronGeometry(0.018, 0));
  const wreckFlameGeo = trackGeo(new THREE.ConeGeometry(0.026, 0.078, 7));

  const wreckFlames: Array<{ flame: THREE.Mesh; halo: THREE.Sprite; phase: number; baseScale: number }> = [];
  const allSmokeSources = [...params.smokeSources];

  for (const w of BURNING_WRECK_SPECS) {
    const wy = evaluateTroyTerrainY(w.x, w.z, width, depth);
    const wg = new THREE.Group();
    wg.position.set(w.x, wy, w.z);
    wg.rotation.y = w.rotationY;
    wg.scale.setScalar(w.scale);

    // Charred blast/fire scorch mark grounded cleanly just above the terrain
    const scorch = new THREE.Mesh(scorchGeo, scorchMat);
    scorch.rotation.x = -Math.PI / 2;
    scorch.position.y = 0.005;
    wg.add(scorch);

    // Splintered charred wooden siege beams & shattered chariot wheel
    const b1 = new THREE.Mesh(beamGeo, charredWoodMat);
    b1.position.set(0.0, 0.016, 0.01);
    b1.rotation.set(0.14, 0.35, 0.22);
    b1.castShadow = true;
    b1.receiveShadow = true;
    wg.add(b1);

    const b2 = new THREE.Mesh(beamGeo, params.darkTimberMat);
    b2.position.set(-0.02, 0.024, -0.015);
    b2.rotation.set(-0.18, -0.75, -0.28);
    b2.castShadow = true;
    b2.receiveShadow = true;
    wg.add(b2);

    const wheel = new THREE.Mesh(brokenWheelGeo, charredWoodMat);
    wheel.rotation.x = Math.PI / 2 + 0.16;
    wheel.position.set(0.05, 0.014, -0.03);
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    wg.add(wheel);

    // Glowing ember coal core + flickering battle flame + warm glow halo
    for (const [cx, cz] of [
      [0, 0],
      [0.024, 0.015],
      [-0.022, -0.01],
    ]) {
      const coal = new THREE.Mesh(coalGeo, emberCoalMat);
      coal.position.set(cx, 0.012, cz);
      coal.scale.set(1.2, 0.55, 1.0);
      wg.add(coal);
    }

    const flame = new THREE.Mesh(wreckFlameGeo, params.flameMat);
    flame.position.set(0, 0.048, 0);
    wg.add(flame);

    const halo = new THREE.Sprite(params.fireHaloMat);
    halo.position.set(0, 0.056, 0);
    halo.scale.set(0.26, 0.26, 1);
    wg.add(halo);
    wreckFlames.push({ flame, halo, phase: w.phase, baseScale: 0.26 });

    group.add(wg);

    // Register a rich rising smoke plume directly above each burning wreckage
    allSmokeSources.push({
      x: w.x,
      y: wy + 0.06,
      z: w.z,
      maxRise: 0.58,
      scale: 0.16,
      count: 6,
    });
  }

  // Scattered grounded battlefield debris: fallen shields, broken spears & arrows stuck in sand
  const fallenShields: Array<[number, number, boolean, number]> = [
    [-0.14, 0.56, true, 0.4],
    [0.32, -0.08, false, -0.6],
    [0.08, -0.34, true, 1.1],
    [0.42, 0.48, false, 0.8],
  ];
  for (const [sx, sz, isTroyShield, rot] of fallenShields) {
    const sy = evaluateTroyTerrainY(sx, sz, width, depth) + 0.004;
    const sh = new THREE.Mesh(
      warriorLib.shieldDishGeo,
      isTroyShield ? params.troyShieldMat : params.achaeanShieldMat,
    );
    sh.position.set(sx, sy, sz);
    sh.rotation.set(0.12, rot, 0.08);
    sh.castShadow = true;
    sh.receiveShadow = true;
    group.add(sh);
  }

  // Embedded battlefield arrows stuck at dramatic angles across the dusty plain
  const stuckArrows: Array<[number, number, number, number]> = [
    [-0.28, 0.06, 0.34, 0.18],
    [-0.08, 0.22, -0.38, 0.22],
    [0.18, 0.54, 0.42, -0.15],
    [0.36, -0.42, -0.30, -0.24],
    [-0.36, 0.48, 0.36, 0.28],
    [0.04, -0.14, -0.44, 0.12],
    [0.26, 0.24, 0.32, -0.26],
    [-0.18, -0.44, -0.36, 0.20],
  ];
  for (const [ax, az, rx, rz] of stuckArrows) {
    const ay = evaluateTroyTerrainY(ax, az, width, depth) + 0.035;
    const stuck = new THREE.Mesh(arrowShaftGeo, params.darkTimberMat);
    stuck.position.set(ax, ay, az);
    stuck.rotation.set(rx, ax * 4, rz);
    group.add(stuck);
  }

  // === 5. RISING LAYERED BATTLEFIELD SMOKE PLUMES ===
  const smokeTex = trackTex(createCloudPuffTexture([88, 76, 68]));
  const smokePuffs: SmokePuffRuntime[] = [];

  let seedIdx = 1;
  for (const src of allSmokeSources) {
    for (let i = 0; i < src.count; i++) {
      const mat = trackMat(
        new THREE.SpriteMaterial({
          map: smokeTex,
          color: 0xffffff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        }),
      );
      const sprite = new THREE.Sprite(mat);
      group.add(sprite);
      smokePuffs.push({
        sprite,
        mat,
        originX: src.x,
        originY: src.y,
        originZ: src.z,
        seed: seedIdx++ * 1.37 + i * 0.85,
        maxRise: src.maxRise,
        baseScale: src.scale,
        windX: 0.18,
        windZ: 0.05,
      });
    }
  }

  // === 6. LOW-LYING SWIRLING GOLDEN BATTLE DUST CLOUDS ===
  const dustTex = trackTex(createCloudPuffTexture([218, 186, 136]));
  const dustPuffs: DustPuffRuntime[] = [];
  const dustCenters: Array<[number, number, number]> = [
    [0.06, 0.44, 0.24],
    [0.14, -0.36, 0.22],
    [0.12, 0.12, 0.24],
    [-0.24, 0.86, 0.26], // dust kicked up by the Trojan war chariot
    [-0.22, 0.26, 0.20],
    [0.34, 0.56, 0.22],
  ];
  for (let i = 0; i < dustCenters.length; i++) {
    const [dx, dz, baseScale] = dustCenters[i];
    const dy = evaluateTroyTerrainY(dx, dz, width, depth) + 0.048;
    const mat = trackMat(
      new THREE.SpriteMaterial({
        map: dustTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      }),
    );
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(dx, dy, dz);
    sprite.scale.set(baseScale, baseScale * 0.62, 1);
    group.add(sprite);
    dustPuffs.push({
      sprite,
      mat,
      cx: dx,
      cy: dy,
      cz: dz,
      radius: 0.045,
      phase: i * 1.15,
      baseScale,
    });
  }

  // === 7. FLOATING INCANDESCENT BATTLEFIELD EMBERS (SINGLE POINTS DRAW CALL) ===
  const emberCount = 46;
  const emberPositions = new Float32Array(emberCount * 3);
  const embers: EmberParticle[] = [];
  let eSeed = 0x92a41c7d;
  const eRand = () => {
    eSeed |= 0;
    eSeed = (eSeed + 0x6d2b79f5) | 0;
    let t = Math.imul(eSeed ^ (eSeed >>> 15), 1 | eSeed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  for (let i = 0; i < emberCount; i++) {
    const x0 = -0.88 + eRand() * 1.56;
    const z0 = -0.96 + eRand() * 1.92;
    const y0 = evaluateTroyTerrainY(x0, z0, width, depth) + 0.04;
    embers.push({
      x0,
      y0,
      z0,
      phase: eRand() * 6.28,
      speed: 0.20 + eRand() * 0.22,
      driftX: 0.14 + eRand() * 0.12,
      driftZ: -0.04 + eRand() * 0.12,
    });
    emberPositions[i * 3] = x0;
    emberPositions[i * 3 + 1] = y0;
    emberPositions[i * 3 + 2] = z0;
  }
  const emberGeo = trackGeo(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.042,
      map: sparkTex,
      color: 0xffa638,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    }),
  );
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  group.add(emberPoints);

  let dustBaseOpacity = 0.24;
  let smokeOpacityMult = 1.0;
  let currentMood: BookShadowMood = 'lamp';
  let lastElapsedSec = 0.35;

  const updateWarriorShadows = (elapsedSec: number) => {
    for (let i = 0; i < animatedFighters.length; i++) {
      const f = animatedFighters[i];
      const kin = evaluateMeleeDuelKinematics(
        elapsedSec,
        f.spec.duelPhase,
        f.spec.duelTurn,
        f.spec.weapon,
      );
      const liveX = f.baseX + f.fwdX * kin.lungeForward;
      const liveZ = f.baseZ + f.fwdZ * kin.lungeForward;

      const s = evaluateWarriorProjectedShadow(
        {
          mood: currentMood,
          x: liveX,
          z: liveZ,
          surfaceY: f.spec.role === 'defender' ? f.baseY + 0.002 : undefined,
          scale: f.spec.scale,
          bobY: kin.bobY,
          torsoLean: kin.torsoLean,
          weaponSwing: kin.weaponSwing,
          isRampartDefender: f.spec.role === 'defender',
          weapon: f.spec.weapon,
        },
        width,
        depth,
      );

      _shadowPos.set(s.x, s.y, s.z);
      _shadowNormal.set(s.normalX, s.normalY, s.normalZ);
      _shadowYawQuat.setFromAxisAngle(_arrowUp, s.yaw);
      _shadowTiltQuat.setFromUnitVectors(_arrowUp, _shadowNormal);
      _shadowQuat.copy(_shadowTiltQuat).multiply(_shadowYawQuat);
      _shadowScale.set(s.widthScale, 1, s.lengthScale);
      _shadowMatrix.compose(_shadowPos, _shadowQuat, _shadowScale);
      warriorShadowMesh.setMatrixAt(i, _shadowMatrix);
    }
    warriorShadowMesh.instanceMatrix.needsUpdate = true;
  };

  const setMood = (mood: 'lamp' | 'daylight' | 'twilight') => {
    currentMood = mood;
    const shadowStyle = WARRIOR_SHADOW_MOOD_STYLE[mood];
    warriorShadowMat.color.setHex(shadowStyle.colorHex);
    warriorShadowMat.opacity = shadowStyle.opacity;

    if (mood === 'daylight') {
      dustBaseOpacity = 0.28;
      smokeOpacityMult = 0.85;
      emberMat.opacity = 0.65;
      sparkPointsMat.opacity = 0.90;
      streakMat.opacity = 0.86;
    } else if (mood === 'twilight') {
      dustBaseOpacity = 0.20;
      smokeOpacityMult = 1.08;
      emberMat.opacity = 0.96;
      sparkPointsMat.opacity = 1.0;
      streakMat.opacity = 0.98;
    } else {
      dustBaseOpacity = 0.24;
      smokeOpacityMult = 1.0;
      emberMat.opacity = 0.88;
      sparkPointsMat.opacity = 0.98;
      streakMat.opacity = 0.94;
    }
    updateWarriorShadows(lastElapsedSec);
  };

  const update = (elapsedSec: number) => {
    lastElapsedSec = elapsedSec;
    // 1. Animate all 27 sculpted miniature human fighters + live terrain-conforming cast shadows
    for (let i = 0; i < animatedFighters.length; i++) {
      const f = animatedFighters[i];
      const kin = evaluateMeleeDuelKinematics(
        elapsedSec,
        f.spec.duelPhase,
        f.spec.duelTurn,
        f.spec.weapon,
      );

      const liveX = f.baseX + f.fwdX * kin.lungeForward;
      const liveZ = f.baseZ + f.fwdZ * kin.lungeForward;

      f.root.position.set(liveX, f.baseY + kin.bobY, liveZ);
      f.upperBody.rotation.x = kin.torsoLean;
      f.upperBody.rotation.y = kin.torsoTwist;
      f.weaponArm.rotation.x = kin.weaponPitch;
      f.weaponArm.rotation.z = kin.weaponSwing;
      f.shieldArm.rotation.x = kin.shieldPitch;
      f.shieldArm.position.y = 0.044 + kin.shieldGuardY;

      if (f.cape) {
        f.cape.rotation.x = 0.26 + Math.max(0, kin.lungeForward * 9) + Math.sin(elapsedSec * 4.8 + f.spec.duelPhase) * 0.12;
      }

      const s = evaluateWarriorProjectedShadow(
        {
          mood: currentMood,
          x: liveX,
          z: liveZ,
          surfaceY: f.spec.role === 'defender' ? f.baseY + 0.002 : undefined,
          scale: f.spec.scale,
          bobY: kin.bobY,
          torsoLean: kin.torsoLean,
          weaponSwing: kin.weaponSwing,
          isRampartDefender: f.spec.role === 'defender',
          weapon: f.spec.weapon,
        },
        width,
        depth,
      );
      _shadowPos.set(s.x, s.y, s.z);
      _shadowNormal.set(s.normalX, s.normalY, s.normalZ);
      _shadowYawQuat.setFromAxisAngle(_arrowUp, s.yaw);
      _shadowTiltQuat.setFromUnitVectors(_arrowUp, _shadowNormal);
      _shadowQuat.copy(_shadowTiltQuat).multiply(_shadowYawQuat);
      _shadowScale.set(s.widthScale, 1, s.lengthScale);
      _shadowMatrix.compose(_shadowPos, _shadowQuat, _shadowScale);
      warriorShadowMesh.setMatrixAt(i, _shadowMatrix);
    }
    warriorShadowMesh.instanceMatrix.needsUpdate = true;

    // 2. 3D Battle-Spark Particle Engine: GPU Points + velocity-aligned molten-steel streaks + impact flashes
    for (let i = 0; i < clashFlashes.length; i++) {
      const cf = clashFlashes[i];
      const kin = evaluateMeleeDuelKinematics(elapsedSec, cf.spec.duelPhase, 0, 'sword');
      cf.flashMat.opacity = kin.clashImpact * 0.96;
      const fs = 0.068 + kin.clashImpact * 0.115;
      cf.flash.scale.set(fs, fs, 1);
    }

    const spPosAttr = sparkPointsGeo.attributes.position as THREE.BufferAttribute;
    const spColAttr = sparkPointsGeo.attributes.color as THREE.BufferAttribute;
    let streakIdx = 0;

    for (let i = 0; i < sparkCount; i++) {
      const spec = sparkSpecs[i];
      const localInClash = i % SPARKS_PER_CLASH;
      const sample = evaluateBattleSparkParticle(spec, elapsedSec, sparkGroundY[i]);

      if (sample.active) {
        spPosAttr.setXYZ(i, sample.x, sample.y, sample.z);
        const boost = 0.42 + sample.intensity * 0.88;
        spColAttr.setXYZ(
          i,
          Math.min(1, sample.r * boost),
          Math.min(1, sample.g * boost),
          Math.min(1, sample.b * boost),
        );
      } else {
        spPosAttr.setXYZ(i, spec.originX, -10, spec.originZ);
        spColAttr.setXYZ(i, 0, 0, 0);
      }

      if (localInClash < STREAKS_PER_CLASH) {
        if (sample.active) {
          _sparkDir.set(sample.vx, sample.vy, sample.vz);
          const speed = _sparkDir.length();
          if (speed > 0.001) {
            _sparkDir.multiplyScalar(1 / speed);
            _sparkDummy.quaternion.setFromUnitVectors(_arrowUp, _sparkDir);
          } else {
            _sparkDummy.quaternion.identity();
          }
          _sparkDummy.position.set(sample.x, sample.y, sample.z);
          const thickness = 0.55 + sample.intensity * 0.72;
          const lengthScale = (0.55 + Math.min(1.6, speed * 1.45)) * (0.45 + sample.intensity * 0.75);
          _sparkDummy.scale.set(thickness, lengthScale, thickness);
          _sparkDummy.updateMatrix();
          sparkStreakMesh.setMatrixAt(streakIdx, _sparkDummy.matrix);
          _sparkColor.setRGB(
            Math.min(1, sample.r * (0.5 + sample.intensity * 0.7)),
            Math.min(1, sample.g * (0.5 + sample.intensity * 0.7)),
            Math.min(1, sample.b * (0.5 + sample.intensity * 0.7)),
          );
          sparkStreakMesh.setColorAt(streakIdx, _sparkColor);
        } else {
          _sparkDummy.position.set(0, -10, 0);
          _sparkDummy.scale.set(0, 0, 0);
          _sparkDummy.updateMatrix();
          sparkStreakMesh.setMatrixAt(streakIdx, _sparkDummy.matrix);
        }
        streakIdx++;
      }
    }
    spPosAttr.needsUpdate = true;
    spColAttr.needsUpdate = true;
    sparkStreakMesh.instanceMatrix.needsUpdate = true;
    if (sparkStreakMesh.instanceColor) {
      sparkStreakMesh.instanceColor.needsUpdate = true;
    }

    // 3. Ballistic flaming arrows flying in real time across the battlefield
    for (let i = 0; i < flamingArrows.length; i++) {
      const fa = flamingArrows[i];
      const sample = evaluateArrowArc(fa.spec, elapsedSec);
      fa.group.visible = sample.active;
      if (sample.active) {
        fa.group.position.set(sample.x, sample.y, sample.z);
        _arrowDir.set(sample.dx, sample.dy, sample.dz);
        fa.group.quaternion.setFromUnitVectors(_arrowUp, _arrowDir);
      }
    }

    // 4. Crackling burning wreckage flames
    for (let i = 0; i < wreckFlames.length; i++) {
      const wf = wreckFlames[i];
      const pulse =
        Math.sin(elapsedSec * 9.4 + wf.phase) * 0.14 +
        Math.sin(elapsedSec * 15.8 + wf.phase * 1.4) * 0.08;
      wf.flame.scale.set(1 + pulse * 0.35, 1 + pulse * 0.85, 1 + pulse * 0.35);
      const hs = wf.baseScale * (1 + pulse * 0.18);
      wf.halo.scale.set(hs, hs, 1);
    }

    // 5. Looping battlefield smoke plumes rising & drifting with the coastal breeze
    for (let i = 0; i < smokePuffs.length; i++) {
      const p = smokePuffs[i];
      const s = evaluateSmokePlumeParticle(
        p.originX,
        p.originY,
        p.originZ,
        elapsedSec,
        p.seed,
        p.maxRise,
        p.baseScale,
        p.windX,
        p.windZ,
      );
      p.sprite.position.set(s.x, s.y, s.z);
      p.sprite.scale.set(s.scale, s.scale, 1);
      p.mat.opacity = s.opacity * smokeOpacityMult;
    }

    // 6. Low swirling battle dust clouds around the fighting warriors & chariot
    for (let i = 0; i < dustPuffs.length; i++) {
      const d = dustPuffs[i];
      const t = elapsedSec * 0.85 + d.phase;
      d.sprite.position.set(
        d.cx + Math.cos(t) * d.radius,
        d.cy + Math.sin(t * 1.4) * 0.012,
        d.cz + Math.sin(t) * d.radius,
      );
      const breath = 0.90 + Math.sin(t * 1.7) * 0.14;
      d.sprite.scale.set(d.baseScale * breath, d.baseScale * 0.60 * breath, 1);
      d.mat.opacity = dustBaseOpacity * (0.78 + 0.22 * Math.sin(t * 1.3));
    }

    // 7. Rising incandescent embers across the battlefield
    const posAttr = emberGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < emberCount; i++) {
      const e = embers[i];
      const u = (((elapsedSec * e.speed + e.phase) % 1) + 1) % 1;
      const ex = e.x0 + e.driftX * u + Math.sin(u * 6.28 + e.phase) * 0.035;
      const ey = e.y0 + u * 0.68;
      const ez = e.z0 + e.driftZ * u + Math.cos(u * 5.1 + e.phase) * 0.03;
      posAttr.setXYZ(i, ex, ey, ez);
    }
    posAttr.needsUpdate = true;
  };

  // Evaluate once immediately at t=0.35 so the very first rendered frame is already alive with mid-air arrows & sparks!
  update(0.35);

  return {
    group,
    update,
    setMood,
    disposables,
  };
}
