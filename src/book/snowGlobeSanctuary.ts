import * as THREE from 'three';
import {
  SANCTUARY_LAYOUT,
  createAlcoveSnowField,
  stepAlcoveSnowField,
  type SnowGlobeState,
} from './snowGlobeMath';
import {
  createChristmasTreeRig,
  createSnowMoundRig,
  createSnowmanRig,
  createSpruceBoughGeometry,
  getSnowSurfaceTexture,
  getSnowflakeSpriteTexture,
} from './snowGlobeModels';
import {
  getFrostedPineNeedleTexture,
  getPineBarkTexture,
  getWoodPlankTexture,
} from './snowGlobeTextures';

export type SanctuaryRaycastResult =
  | { target: 'ornament'; ornamentId: string }
  | { target: 'mound' }
  | { target: 'snowman' }
  | { target: 'tree'; localPoint: THREE.Vector3 }
  | null;

export interface SnowGlobeSanctuaryRig {
  scene: THREE.Scene;
  syncState(state: SnowGlobeState): void;
  raycast(raycaster: THREE.Raycaster, mode?: 'place' | 'remove'): SanctuaryRaycastResult;
  triggerMoundScoop(): void;
  triggerSnowmanCheer(): void;
  update(dt: number, elapsedSec: number): void;
  dispose(): void;
}

function createWarmGlowSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255, 232, 168, 0.92)');
  grad.addColorStop(0.35, 'rgba(255, 192, 98, 0.42)');
  grad.addColorStop(0.75, 'rgba(255, 152, 62, 0.10)');
  grad.addColorStop(1, 'rgba(255, 140, 48, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Warm, intimate, lantern-lit shaded winter nook inside the glass snow globe:
 * a sheltered snowy corner bathed in a golden-amber shaft of overhead light,
 * ringed by a rustic snow-capped wooden fence draped in warm fairy lights,
 * antique glowing garden lanterns, stacked birch firewood, and soft falling snow.
 */
export function createSnowGlobeSanctuaryRig(options: {
  environment: THREE.Texture | null;
  isSoftwareGl: boolean;
}): SnowGlobeSanctuaryRig {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0f1b);
  scene.fog = new THREE.FogExp2(0x0b0f1b, 0.074);
  if (options.environment) {
    scene.environment = options.environment;
    scene.environmentIntensity = 0.24;
  }

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];

  const trackMesh = <T extends THREE.Mesh>(mesh: T): T => {
    disposableGeoms.push(mesh.geometry);
    if (Array.isArray(mesh.material)) {
      mesh.material.forEach((m) => disposableMats.push(m));
    } else {
      disposableMats.push(mesh.material);
    }
    return mesh;
  };

  // -------------------------------------------------------------------------
  // 1. Warm "Ламповое" Lighting: Focused Golden Overhead Shaft + Velvet Shadow Surround
  // -------------------------------------------------------------------------
  const hemiLight = new THREE.HemisphereLight(0x6c82ac, 0x2d1d14, 0.44);
  scene.add(hemiLight);

  const overheadSpot = new THREE.SpotLight(0xffd996, 56, 15.5, 0.56, 0.94, 1.38);
  overheadSpot.position.set(0.08, 6.2, 0.45);
  overheadSpot.target.position.set(0.05, 0.35, 0.05);
  if (!options.isSoftwareGl) {
    overheadSpot.castShadow = true;
    overheadSpot.shadow.mapSize.set(1024, 1024);
    overheadSpot.shadow.bias = -0.0004;
    overheadSpot.shadow.normalBias = 0.02;
  }
  scene.add(overheadSpot, overheadSpot.target);

  // Soft warm amber front bounce so ornaments & snowman face read warmly inside the shaded nook
  const warmFill = new THREE.DirectionalLight(0xffcf94, 0.46);
  warmFill.position.set(-1.5, 2.5, 4.4);
  scene.add(warmFill);

  // Cozy golden hearth/fairy-light radiance near the tree & snow clearing
  const treeGlowLight = new THREE.PointLight(0xffbd64, 1.15, 6.8, 1.5);
  treeGlowLight.position.set(
    SANCTUARY_LAYOUT.treePos[0] + 0.25,
    1.35,
    SANCTUARY_LAYOUT.treePos[2] + 0.55,
  );
  scene.add(treeGlowLight);

  // Warm golden volumetric overhead light shaft descending from above
  const beamGeom = new THREE.CylinderGeometry(0.46, 3.35, 6.35, 32, 1, true);
  const beamMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(0xffdfa6) },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float edge = pow(abs(dot(normalize(vNormalView), normalize(vViewDir))), 1.5);
        float vertical = smoothstep(0.0, 0.24, vUv.y) * smoothstep(1.0, 0.5, vUv.y);
        float shimmer = 0.92 + 0.08 * sin(uTime * 0.95 + vUv.x * 12.566);
        float alpha = edge * vertical * 0.145 * shimmer;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
  const lightBeam = trackMesh(new THREE.Mesh(beamGeom, beamMat));
  lightBeam.position.set(0.08, 3.18, 0.18);
  lightBeam.renderOrder = 6;
  scene.add(lightBeam);

  // -------------------------------------------------------------------------
  // 2. Sculpted Snowy Clearing Floor & Cozy Sheltered Winter Corner Surround
  // -------------------------------------------------------------------------
  const snowTex = getSnowSurfaceTexture();
  const terrainGeom = new THREE.PlaneGeometry(26, 26, 56, 56);
  terrainGeom.rotateX(-Math.PI / 2);
  const tPos = terrainGeom.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i);
    const r = Math.hypot(x, z);
    const driftFactor = THREE.MathUtils.smoothstep(r, 2.5, 7.6);
    const waves =
      Math.sin(x * 0.62 + 0.4) * Math.cos(z * 0.55 - 0.3) * 0.36 +
      Math.sin((x + z) * 0.34) * 0.22;
    const bank = driftFactor * (0.92 + Math.max(0, waves));
    const clearingRoll = (1 - driftFactor) * Math.sin(x * 1.35) * Math.cos(z * 1.35) * 0.018;
    tPos.setY(i, bank + clearingRoll);
  }
  terrainGeom.computeVertexNormals();

  const useBump = !options.isSoftwareGl;
  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xe6eaf4,
    roughness: 0.94,
    metalness: 0.01,
    ...(useBump ? { bumpMap: snowTex, bumpScale: 0.025 } : {}),
  });
  const terrain = trackMesh(new THREE.Mesh(terrainGeom, terrainMat));
  terrain.receiveShadow = !options.isSoftwareGl;
  scene.add(terrain);

  // Shared cozy nook materials
  const woodTex = getWoodPlankTexture();
  const barkTex = getPineBarkTexture();
  const glowSpriteTex = createWarmGlowSpriteTexture();
  disposableTexs.push(glowSpriteTex);

  const fenceWoodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    ...(useBump ? { bumpMap: woodTex, bumpScale: 0.02 } : {}),
    color: 0x9c7b60,
    roughness: 0.9,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf2f4fa,
    roughness: 0.93,
    ...(useBump ? { bumpMap: snowTex, bumpScale: 0.014 } : {}),
  });
  const wroughtIronMat = new THREE.MeshStandardMaterial({
    color: 0x262120,
    metalness: 0.68,
    roughness: 0.46,
  });
  const lanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffebb8,
    emissive: 0xffa638,
    emissiveIntensity: 2.1,
    roughness: 0.16,
  });
  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1e1814, roughness: 0.9 });
  disposableMats.push(fenceWoodMat, snowCapMat, wroughtIronMat, lanternGlassMat, wireMat);

  const fairyBulbs: Array<{ mat: THREE.MeshStandardMaterial; phase: number }> = [];
  const lanternHalos: Array<{ sprite: THREE.Sprite; phase: number; baseScale: number }> = [];

  // 2a. Curved Rustic Snow-Capped Wooden Fence with Draped Warm Fairy String Lights
  const fencePostPositions: THREE.Vector3[] = [];
  const fencePostCount = 7;
  const postGeom = new THREE.CylinderGeometry(0.068, 0.082, 0.96, 8);
  const postSnowGeom = new THREE.SphereGeometry(0.085, 8, 6);
  disposableGeoms.push(postGeom, postSnowGeom);

  for (let i = 0; i < fencePostCount; i++) {
    const u = i / (fencePostCount - 1);
    const angle = -Math.PI * 0.86 + u * Math.PI * 0.72; // gentle arc behind clearing
    const rad = 3.45 + Math.sin(u * Math.PI) * 0.18;
    const px = Math.cos(angle) * rad;
    const pz = Math.sin(angle) * rad - 0.18;
    const baseY = 0.06;

    const post = new THREE.Mesh(postGeom, fenceWoodMat);
    post.position.set(px, baseY + 0.46, pz);
    post.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.025;
    scene.add(post);

    const cap = new THREE.Mesh(postSnowGeom, snowCapMat);
    cap.scale.set(1.06, 0.45, 1.06);
    cap.position.set(px, baseY + 0.95, pz);
    scene.add(cap);

    fencePostPositions.push(new THREE.Vector3(px, baseY + 0.86, pz));
  }

  // Horizontal fence rails + warm sagging fairy-light cables between consecutive posts
  const fenceBulbGeom = new THREE.SphereGeometry(0.036, 7, 7);
  disposableGeoms.push(fenceBulbGeom);

  for (let i = 0; i < fencePostPositions.length - 1; i++) {
    const a = fencePostPositions[i];
    const b = fencePostPositions[i + 1];
    const dist = a.distanceTo(b);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);

    for (const railOffsetY of [-0.18, -0.52]) {
      const railGeom = new THREE.BoxGeometry(0.048, 0.085, dist + 0.06);
      disposableGeoms.push(railGeom);
      const rail = new THREE.Mesh(railGeom, fenceWoodMat);
      rail.position.set(mid.x, mid.y + railOffsetY, mid.z);
      rail.rotation.y = yaw;
      scene.add(rail);
    }

    // Sagging warm fairy-light garland draped along the top of the wooden fence
    const sagMid = mid.clone();
    sagMid.y -= 0.19;
    const wireCurve = new THREE.QuadraticBezierCurve3(a, sagMid, b);
    const cordGeom = new THREE.TubeGeometry(wireCurve, 12, 0.008, 5, false);
    disposableGeoms.push(cordGeom);
    scene.add(new THREE.Mesh(cordGeom, wireMat));

    const bulbHaloMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposableMats.push(bulbHaloMat);

    const bulbsPerSpan = 4;
    for (let k = 1; k <= bulbsPerSpan; k++) {
      const pt = wireCurve.getPoint(k / (bulbsPerSpan + 1));
      const bMat = new THREE.MeshStandardMaterial({
        color: 0xffe4a0,
        emissive: 0xffb347,
        emissiveIntensity: 2.1,
        roughness: 0.15,
      });
      disposableMats.push(bMat);
      const bulb = new THREE.Mesh(fenceBulbGeom, bMat);
      bulb.position.set(pt.x, pt.y - 0.025, pt.z);
      scene.add(bulb);
      if (k % 2 === 1) {
        const bGlow = new THREE.Sprite(bulbHaloMat);
        bGlow.position.set(pt.x, pt.y - 0.025, pt.z);
        bGlow.scale.set(0.36, 0.36, 1);
        bGlow.renderOrder = 7;
        scene.add(bGlow);
      }
      fairyBulbs.push({ mat: bMat, phase: i * 1.4 + k * 0.85 });
    }
  }

  // 2b. Two Cozy Antique Wrought-Iron & Brass Snow-Capped Lanterns Flanking the Clearing
  const buildCozyLantern = (x: number, z: number, postHeight: number, phase: number) => {
    const lGroup = new THREE.Group();
    lGroup.position.set(x, 0.02, z);

    // Rustic timber lantern stump / post
    const stumpGeom = new THREE.CylinderGeometry(0.14, 0.17, postHeight, 10);
    disposableGeoms.push(stumpGeom);
    const stump = new THREE.Mesh(stumpGeom, fenceWoodMat);
    stump.position.y = postHeight * 0.5;
    lGroup.add(stump);

    const ly = postHeight;
    const basePlinth = trackMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.05, 8), wroughtIronMat));
    basePlinth.position.y = ly + 0.025;
    const glass = trackMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.088, 0.24, 8), lanternGlassMat));
    glass.position.y = ly + 0.17;
    const roof = trackMesh(new THREE.Mesh(new THREE.ConeGeometry(0.155, 0.12, 8), wroughtIronMat));
    roof.position.y = ly + 0.34;
    const snowRoof = trackMesh(new THREE.Mesh(new THREE.ConeGeometry(0.148, 0.06, 8), snowCapMat));
    snowRoof.position.y = ly + 0.37;
    const finial = trackMesh(new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), wroughtIronMat));
    finial.position.y = ly + 0.42;

    for (let s = 0; s < 4; s++) {
      const sa = (s * Math.PI) / 2 + Math.PI / 4;
      const bar = trackMesh(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.26, 5), wroughtIronMat));
      bar.position.set(Math.cos(sa) * 0.105, ly + 0.17, Math.sin(sa) * 0.105);
      lGroup.add(bar);
    }

    // Soft additive warm candle glow halo sprite
    const haloMat = new THREE.SpriteMaterial({
      map: glowSpriteTex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    disposableMats.push(haloMat);
    const halo = new THREE.Sprite(haloMat);
    halo.position.y = ly + 0.18;
    halo.scale.set(1.15, 1.15, 1);
    halo.renderOrder = 7;
    lanternHalos.push({ sprite: halo, phase, baseScale: 1.15 });

    lGroup.add(basePlinth, glass, roof, snowRoof, finial, halo);
    scene.add(lGroup);
  };

  buildCozyLantern(-2.32, -1.18, 0.76, 0.4);
  buildCozyLantern(2.42, -1.04, 0.68, 2.3);

  // 2c. Cozy Snow-Dusted Rustic Firewood Stack & Bench on Left Flank
  const benchGroup = new THREE.Group();
  benchGroup.position.set(-2.55, 0.04, 0.62);
  benchGroup.rotation.y = 0.62;
  const seat = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.07, 0.36), fenceWoodMat));
  seat.position.y = 0.38;
  const legL = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.32), fenceWoodMat));
  legL.position.set(-0.44, 0.19, 0);
  const legR = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.38, 0.32), fenceWoodMat));
  legR.position.set(0.44, 0.19, 0);
  const seatSnow = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.04, 0.32), snowCapMat));
  seatSnow.position.set(-0.22, 0.425, 0);
  // Folded cozy burgundy wool blanket draped on right side of the bench
  const blanketMat = new THREE.MeshStandardMaterial({ color: 0x8a222c, roughness: 0.9 });
  disposableMats.push(blanketMat);
  const blanketTop = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.055, 0.38), blanketMat));
  blanketTop.position.set(0.28, 0.435, 0.01);
  const blanketDrop = trackMesh(new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.24, 0.045), blanketMat));
  blanketDrop.position.set(0.28, 0.32, 0.19);
  benchGroup.add(seat, legL, legR, seatSnow, blanketTop, blanketDrop);
  scene.add(benchGroup);

  // Small stacked birch firewood logs nestled right beside the left lantern
  const logBarkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: 0xbba490,
    roughness: 0.92,
  });
  disposableMats.push(logBarkMat);
  const logGeom = new THREE.CylinderGeometry(0.07, 0.075, 0.56, 8);
  logGeom.rotateZ(Math.PI / 2);
  disposableGeoms.push(logGeom);
  const logOffsets: Array<[number, number, number]> = [
    [-2.48, 0.08, -0.52],
    [-2.44, 0.08, -0.37],
    [-2.46, 0.08, -0.22],
    [-2.47, 0.19, -0.44],
    [-2.45, 0.19, -0.29],
    [-2.46, 0.30, -0.36],
  ];
  for (const [lx, ly, lz] of logOffsets) {
    const log = new THREE.Mesh(logGeom, logBarkMat);
    log.position.set(lx, ly, lz);
    log.rotation.y = 0.25;
    scene.add(log);
  }

  // 2d. Realistic Multi-Branch Snow-Frosted Forest Spruces Framing the Twilight Perimeter
  const bgFrostedNeedleTex = getFrostedPineNeedleTexture();
  const bgPineDarkMat = new THREE.MeshStandardMaterial({
    map: bgFrostedNeedleTex,
    color: 0x9ab3a8,
    vertexColors: true,
    roughness: 0.94,
  });
  const bgPineMidMat = new THREE.MeshStandardMaterial({
    map: bgFrostedNeedleTex,
    color: 0xb2cabf,
    vertexColors: true,
    roughness: 0.92,
  });
  const bgTrunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    color: 0x6b5442,
    roughness: 0.95,
  });
  const boulderMat = new THREE.MeshStandardMaterial({ color: 0x3b3d46, roughness: 0.94 });
  disposableMats.push(bgPineDarkMat, bgPineMidMat, bgTrunkMat, boulderMat);

  const bgTrunkGeom = new THREE.CylinderGeometry(0.08, 0.22, 3.8, 7);
  const bgBoughWide = createSpruceBoughGeometry(1.42, 0.96, 0.24);
  const bgBoughMid = createSpruceBoughGeometry(1.08, 0.76, 0.20);
  const bgBoughTop = createSpruceBoughGeometry(0.70, 0.50, 0.16);
  const bgLeaderGeom = new THREE.ConeGeometry(0.24, 0.72, 7);
  const bgBoulderGeom = new THREE.DodecahedronGeometry(0.68, 1);
  const bgRockSnowGeom = new THREE.SphereGeometry(0.56, 10, 8);
  disposableGeoms.push(
    bgTrunkGeom,
    bgBoughWide,
    bgBoughMid,
    bgBoughTop,
    bgLeaderGeom,
    bgBoulderGeom,
    bgRockSnowGeom,
  );

  const ringAngles = [-2.72, -2.30, -1.90, -1.48, -1.06, -0.66, -0.26, 0.24, 0.68, 2.52, 2.90];
  ringAngles.forEach((angle, idx) => {
    const dist = 5.5 + (idx % 3) * 0.92;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist - 0.75;
    const hScale = 0.95 + (idx % 4) * 0.22;

    const bgTree = new THREE.Group();
    const trunk = new THREE.Mesh(bgTrunkGeom, bgTrunkMat);
    trunk.position.y = 1.9 * hScale;
    trunk.scale.set(1, hScale, 1);
    bgTree.add(trunk);

    const whorlSpecs: Array<{ y: number; geom: THREE.BufferGeometry; count: number; pitch: number }> = [
      { y: 0.72, geom: bgBoughWide, count: 6, pitch: 0.26 },
      { y: 1.38, geom: bgBoughWide, count: 6, pitch: 0.30 },
      { y: 2.04, geom: bgBoughMid, count: 6, pitch: 0.27 },
      { y: 2.68, geom: bgBoughMid, count: 6, pitch: 0.23 },
      { y: 3.26, geom: bgBoughTop, count: 5, pitch: 0.19 },
      { y: 3.78, geom: bgBoughTop, count: 5, pitch: 0.15 },
    ];

    whorlSpecs.forEach((w, wi) => {
      for (let b = 0; b < w.count; b++) {
        const ba = wi * 0.72 + (b / w.count) * Math.PI * 2 + Math.sin(idx * 2.1 + b) * 0.14;
        const bough = new THREE.Mesh(w.geom, (wi + b) % 2 === 0 ? bgPineDarkMat : bgPineMidMat);
        bough.position.y = w.y * hScale;
        bough.rotation.set(w.pitch, ba, 0);
        bgTree.add(bough);
      }
    });

    const leader = new THREE.Mesh(bgLeaderGeom, bgPineMidMat);
    leader.position.y = 4.28 * hScale;
    bgTree.add(leader);

    bgTree.position.set(x, 0.14, z);
    bgTree.rotation.y = idx * 0.9;
    scene.add(bgTree);
  });

  const rockCoords: Array<[number, number, number, number]> = [
    [-3.15, 0.14, -2.55, 1.02],
    [-2.05, 0.10, -3.25, 0.82],
    [2.78, 0.14, -2.45, 0.96],
    [3.45, 0.18, -1.15, 0.86],
  ];
  for (const [rx, ry, rz, rs] of rockCoords) {
    const rock = new THREE.Mesh(bgBoulderGeom, boulderMat);
    rock.position.set(rx, ry, rz);
    rock.scale.set(rs * 1.25, rs * 0.62, rs);
    rock.rotation.set(0.2, rx, 0.15);
    scene.add(rock);

    const snowCap = new THREE.Mesh(bgRockSnowGeom, snowCapMat);
    snowCap.position.set(rx, ry + rs * 0.32, rz);
    snowCap.scale.set(rs * 1.15, rs * 0.32, rs * 0.95);
    scene.add(snowCap);
  }

  // -------------------------------------------------------------------------
  // 3. Full-Scale Interactive Christmas Tree, Snowman & Snow Mound
  // -------------------------------------------------------------------------
  const treeRig = createChristmasTreeRig({ miniature: false, enableBump: useBump });
  treeRig.group.position.set(
    SANCTUARY_LAYOUT.treePos[0],
    SANCTUARY_LAYOUT.treePos[1],
    SANCTUARY_LAYOUT.treePos[2],
  );
  scene.add(treeRig.group);

  const snowmanRig = createSnowmanRig({ miniature: false, enableBump: useBump });
  snowmanRig.group.position.set(
    SANCTUARY_LAYOUT.snowmanPos[0],
    SANCTUARY_LAYOUT.snowmanPos[1],
    SANCTUARY_LAYOUT.snowmanPos[2],
  );
  snowmanRig.group.rotation.y = -0.22;
  scene.add(snowmanRig.group);

  const moundRig = createSnowMoundRig({ miniature: false });
  moundRig.group.position.set(
    SANCTUARY_LAYOUT.moundPos[0],
    SANCTUARY_LAYOUT.moundPos[1],
    SANCTUARY_LAYOUT.moundPos[2],
  );
  scene.add(moundRig.group);

  // -------------------------------------------------------------------------
  // 4. Toggleable Two-Layer Falling Snow + Warm Golden Floating Light Motes
  // -------------------------------------------------------------------------
  const snowflakeTex = getSnowflakeSpriteTexture();
  const flakeCount = options.isSoftwareGl ? 170 : 320;
  const alcoveSnow = createAlcoveSnowField(flakeCount, 5.4, 0.04, 5.6, 9031);
  const snowGeom = new THREE.BufferGeometry();
  const snowPosAttr = new THREE.BufferAttribute(alcoveSnow.positions, 3);
  snowGeom.setAttribute('position', snowPosAttr);
  disposableGeoms.push(snowGeom);

  const snowMat = new THREE.PointsMaterial({
    map: snowflakeTex,
    size: 0.108,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.96,
    depthWrite: false,
    color: 0xffffff,
  });
  disposableMats.push(snowMat);

  const snowPoints = new THREE.Points(snowGeom, snowMat);
  snowPoints.renderOrder = 8;
  scene.add(snowPoints);

  // Foreground gentle bokeh flakes for atmospheric depth inside the glass globe
  const nearFlakeCount = options.isSoftwareGl ? 56 : 110;
  const nearSnow = createAlcoveSnowField(nearFlakeCount, 3.8, 0.22, 4.9, 13477);
  for (let i = 0; i < nearSnow.count; i++) {
    nearSnow.speeds[i] *= 0.78;
  }
  const nearSnowGeom = new THREE.BufferGeometry();
  const nearSnowPosAttr = new THREE.BufferAttribute(nearSnow.positions, 3);
  nearSnowGeom.setAttribute('position', nearSnowPosAttr);
  disposableGeoms.push(nearSnowGeom);

  const nearSnowMat = new THREE.PointsMaterial({
    map: snowflakeTex,
    size: 0.174,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.70,
    depthWrite: false,
    color: 0xf2f7ff,
  });
  disposableMats.push(nearSnowMat);

  const nearSnowPoints = new THREE.Points(nearSnowGeom, nearSnowMat);
  nearSnowPoints.renderOrder = 9;
  scene.add(nearSnowPoints);

  // Subtle warm golden light motes drifting inside the overhead shaft
  const moteCount = options.isSoftwareGl ? 24 : 46;
  const motePositions = new Float32Array(moteCount * 3);
  for (let i = 0; i < moteCount; i++) {
    const a = i * 2.39996;
    const r = 0.4 + ((i * 0.37) % 1) * 2.4;
    motePositions[i * 3] = Math.cos(a) * r;
    motePositions[i * 3 + 1] = 0.45 + ((i * 0.618) % 1) * 3.4;
    motePositions[i * 3 + 2] = Math.sin(a) * r;
  }
  const moteGeom = new THREE.BufferGeometry();
  const moteAttr = new THREE.BufferAttribute(motePositions, 3);
  moteGeom.setAttribute('position', moteAttr);
  disposableGeoms.push(moteGeom);

  const moteMat = new THREE.PointsMaterial({
    map: glowSpriteTex,
    size: 0.11,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    color: 0xffd890,
  });
  disposableMats.push(moteMat);
  const motePoints = new THREE.Points(moteGeom, moteMat);
  motePoints.renderOrder = 10;
  scene.add(motePoints);

  let targetTreeLight = 0.85;
  let snowfallEnabled = true;
  let snowFade = 1;

  return {
    scene,
    syncState(state: SnowGlobeState) {
      snowfallEnabled = state.snowfallEnabled;
      treeRig.syncState(state.tree);
      snowmanRig.syncState(state.snowman);
      moundRig.syncSnowmanStage(state.snowman.stage);
      const snowmanLanternBoost = state.snowman.stage >= 2 && state.snowman.arms === 'lantern' ? 0.5 : 0;
      targetTreeLight = 0.68 + treeRig.getLightIntensity() * 2.2 + snowmanLanternBoost;
    },
    raycast(raycaster: THREE.Raycaster, mode: 'place' | 'remove' = 'place'): SanctuaryRaycastResult {
      // In 'remove' mode, prioritize hitting individual placed ornaments directly!
      if (mode === 'remove') {
        const ornHits = raycaster.intersectObjects(treeRig.getOrnamentHitMeshes(), false);
        if (ornHits.length > 0) {
          const id = ornHits[0].object.userData?.ornamentId;
          if (typeof id === 'string') {
            return { target: 'ornament', ornamentId: id };
          }
        }
      }

      const targets: THREE.Object3D[] = [moundRig.hitProxy, treeRig.hitProxy];
      if (snowmanRig.hitProxy.visible) {
        targets.push(snowmanRig.hitProxy);
      }
      const hits = raycaster.intersectObjects(targets, false);
      if (hits.length === 0) return null;
      const first = hits[0];
      if (first.object === moundRig.hitProxy) {
        return { target: 'mound' };
      }
      if (first.object === snowmanRig.hitProxy) {
        return { target: 'snowman' };
      }
      if (first.object === treeRig.hitProxy) {
        const localPoint = treeRig.group.worldToLocal(first.point.clone());
        return { target: 'tree', localPoint };
      }
      return null;
    },
    triggerMoundScoop() {
      moundRig.triggerScoop();
    },
    triggerSnowmanCheer() {
      snowmanRig.triggerCheer();
    },
    update(dt: number, elapsedSec: number) {
      beamMat.uniforms.uTime.value = elapsedSec;

      const targetSnowFade = snowfallEnabled ? 1 : 0;
      snowFade += (targetSnowFade - snowFade) * Math.min(1, dt * 6.5);
      if (Math.abs(targetSnowFade - snowFade) < 0.005) {
        snowFade = targetSnowFade;
      }

      const snowVisible = snowFade > 0.01;
      snowPoints.visible = snowVisible;
      nearSnowPoints.visible = snowVisible;
      if (snowVisible) {
        snowMat.opacity = 0.96 * snowFade;
        nearSnowMat.opacity = 0.70 * snowFade;
        stepAlcoveSnowField(alcoveSnow, dt, elapsedSec, 5.4, 0.04, 5.6);
        snowPosAttr.needsUpdate = true;
        stepAlcoveSnowField(nearSnow, dt, elapsedSec * 0.85, 3.8, 0.22, 4.9);
        nearSnowPosAttr.needsUpdate = true;
      }

      // Lazy vertical drift on golden light motes
      for (let i = 0; i < moteCount; i++) {
        const idx = i * 3;
        motePositions[idx + 1] += Math.sin(elapsedSec * 0.7 + i) * 0.03 * dt;
        motePositions[idx] += Math.cos(elapsedSec * 0.45 + i * 1.2) * 0.025 * dt;
      }
      moteAttr.needsUpdate = true;

      for (const fb of fairyBulbs) {
        fb.mat.emissiveIntensity = 1.45 + 0.55 * Math.sin(elapsedSec * 2.1 + fb.phase);
      }
      for (const h of lanternHalos) {
        const pulse = 1 + 0.08 * Math.sin(elapsedSec * 3.4 + h.phase);
        h.sprite.scale.set(h.baseScale * pulse, h.baseScale * pulse, 1);
      }

      treeRig.update(elapsedSec);
      snowmanRig.update(elapsedSec, dt);
      moundRig.update(dt);

      const twinkle = 1 + Math.sin(elapsedSec * 2.1) * 0.06;
      treeGlowLight.intensity = targetTreeLight * twinkle;
    },
    dispose() {
      treeRig.dispose();
      snowmanRig.dispose();
      moundRig.dispose();
      disposableGeoms.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableTexs.forEach((t) => t.dispose());
    },
  };
}
