import * as THREE from 'three';
import { computeDomeBezelGeometrySpec } from './deskSnowGlobeMath';
import {
  SANCTUARY_LAYOUT,
  SNOWGLOBE_DESK_PLACEMENT,
  createDomeSnowField,
  stepDomeSnowField,
  type SnowGlobeState,
} from './snowGlobeMath';
import {
  createChristmasTreeRig,
  createSnowMoundRig,
  createSnowmanRig,
  getSnowSurfaceTexture,
  getSnowflakeSpriteTexture,
} from './snowGlobeModels';
import { getBrassPlaqueTexture, getTurnedWalnutTexture } from './snowGlobeTextures';

export interface DeskSnowGlobeRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  syncState(state: SnowGlobeState): void;
  triggerShake(strength?: number): void;
  setHovered(hovered: boolean): void;
  update(dt: number, elapsedSec: number): void;
  dispose(): void;
}

/**
 * Builds a sculpted, vertex-colored snowy clearing floor strictly bounded inside
 * the blown-glass dome wall, with soft cool-blue perimeter shading and subtle
 * ambient grounding pools beneath the miniature tree and snowman.
 */
function createInteriorSnowFloorGeometry(
  rimRadius: number,
  seatY: number,
  miniScale: number,
): THREE.BufferGeometry {
  const geom = new THREE.CylinderGeometry(rimRadius, rimRadius * 0.96, 0.042, 40, 4, false);
  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const treeX = SANCTUARY_LAYOUT.miniTreePos[0] * miniScale;
  const treeZ = SANCTUARY_LAYOUT.miniTreePos[2] * miniScale;
  const snowX = SANCTUARY_LAYOUT.miniSnowmanPos[0] * miniScale;
  const snowZ = SANCTUARY_LAYOUT.miniSnowmanPos[2] * miniScale;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const rNorm = THREE.MathUtils.clamp(r / Math.max(0.01, rimRadius), 0, 1);

    let newY = y;
    if (y > 0) {
      // Gentle crowned snowdrift inside the dome tapering smoothly down to the brass rim
      const crown = Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.72) * 0.024;
      const drift =
        0.0045 * Math.sin(x * 18 + 0.6) * Math.cos(z * 16 - 0.4) * (1 - rNorm * 0.65);
      newY = 0.006 + crown + drift;
    } else {
      newY = -0.024;
    }
    pos.setY(i, newY);

    // Subtle cool-glacier rim shadow where snow presses against the glass & soft contact AO under tree/snowman
    const edgeShade = THREE.MathUtils.lerp(1.0, 0.83, Math.pow(rNorm, 2.2));
    const dTree = Math.hypot(x - treeX, z - treeZ);
    const treeAo = 1 - Math.exp(-(dTree * dTree) / 0.012) * 0.22;
    const dSnow = Math.hypot(x - snowX, z - snowZ);
    const snowAo = 1 - Math.exp(-(dSnow * dSnow) / 0.0065) * 0.16;
    const ao = edgeShade * treeAo * snowAo;

    const coolEdge = Math.pow(rNorm, 1.8);
    colors[i * 3] = THREE.MathUtils.clamp(ao * THREE.MathUtils.lerp(1.0, 0.88, coolEdge), 0.65, 1.0);
    colors[i * 3 + 1] = THREE.MathUtils.clamp(ao * THREE.MathUtils.lerp(0.995, 0.93, coolEdge), 0.70, 1.0);
    colors[i * 3 + 2] = THREE.MathUtils.clamp(ao * THREE.MathUtils.lerp(0.99, 1.0, coolEdge), 0.78, 1.0);
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.translate(0, seatY, 0);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Handcrafted turned-walnut and antique-brass blown-glass snow globe sitting on the
 * desk to the right of the chibi plush figurine. Displays a crystal-clear live 1:1
 * miniature of the user's decorated Christmas tree and snowman inside an optical dome.
 */
export function createDeskSnowGlobeRig(options: {
  isSoftwareGl: boolean;
  flakeCount?: number;
  castShadow?: boolean;
}): DeskSnowGlobeRig {
  const group = new THREE.Group();
  group.name = 'DeskSnowGlobe';
  group.position.set(
    SNOWGLOBE_DESK_PLACEMENT.x,
    SNOWGLOBE_DESK_PLACEMENT.y,
    SNOWGLOBE_DESK_PLACEMENT.z,
  );
  // Angle slightly toward the desk viewer so both tree and snowman face the user
  group.rotation.y = -0.34;

  const baseR = SNOWGLOBE_DESK_PLACEMENT.baseRadius;
  const domeR = SNOWGLOBE_DESK_PLACEMENT.domeRadius;
  const domeY = SNOWGLOBE_DESK_PLACEMENT.domeCenterY;
  const bezelSpec = computeDomeBezelGeometrySpec(domeR, domeY);
  const seatY = bezelSpec.seatY;
  const seatR = bezelSpec.seatRadius;

  // 1. Turned Walnut Pedestal Base (48-segment heirloom ogee molding rising cleanly to the glass seat)
  const baseProfile = [
    new THREE.Vector2(0.0, 0.004),
    new THREE.Vector2(baseR * 1.02, 0.004),
    new THREE.Vector2(baseR * 1.045, 0.022),
    new THREE.Vector2(baseR * 1.015, 0.048),
    new THREE.Vector2(baseR * 0.93, 0.074),
    new THREE.Vector2(baseR * 0.875, 0.125),
    new THREE.Vector2(baseR * 0.865, 0.175),
    new THREE.Vector2(baseR * 0.905, 0.212),
    new THREE.Vector2(baseR * 0.885, 0.242),
    new THREE.Vector2(seatR + 0.022, seatY - 0.014),
    new THREE.Vector2(seatR + 0.008, seatY - 0.002),
    new THREE.Vector2(seatR - 0.016, seatY - 0.016),
    new THREE.Vector2(0.0, seatY - 0.016),
  ];
  const walnutTex = getTurnedWalnutTexture();
  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutTex,
    ...(!options.isSoftwareGl ? { bumpMap: walnutTex, bumpScale: 0.006 } : {}),
    color: 0xc9a88e,
    roughness: 0.34,
    metalness: 0.06,
    envMapIntensity: 0.85,
  });
  const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 48), walnutMat);
  baseMesh.castShadow = options.castShadow ?? !options.isSoftwareGl;
  baseMesh.receiveShadow = !options.isSoftwareGl;
  group.add(baseMesh);

  // Dark forest-green velvet felt base pad resting flush on the desk
  const feltMat = new THREE.MeshStandardMaterial({
    color: 0x16241a,
    roughness: 0.96,
    metalness: 0,
  });
  const feltPad = new THREE.Mesh(new THREE.CylinderGeometry(baseR * 0.99, baseR * 1.01, 0.008, 36), feltMat);
  feltPad.position.y = 0.004;
  group.add(feltPad);

  // Stepped antique brass collar bezel where the blown-glass dome locks flush into the walnut pedestal
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdab45e,
    roughness: 0.24,
    metalness: 0.88,
    envMapIntensity: 1.25,
  });
  const bezelProfile = [
    new THREE.Vector2(seatR - 0.008, seatY - 0.012),
    new THREE.Vector2(seatR + 0.025, seatY - 0.012),
    new THREE.Vector2(seatR + 0.028, seatY + 0.002),
    new THREE.Vector2(seatR + 0.018, seatY + 0.014),
    new THREE.Vector2(seatR + 0.004, seatY + 0.012),
    new THREE.Vector2(seatR - 0.006, seatY - 0.004),
  ];
  const collar = new THREE.Mesh(new THREE.LatheGeometry(bezelProfile, 48), brassMat);
  group.add(collar);

  // Delicate lower brass decorative inlay fillet ring around the walnut pedestal foot
  const lowerTrim = new THREE.Mesh(new THREE.TorusGeometry(baseR * 0.935, 0.0075, 8, 44), brassMat);
  lowerTrim.rotation.x = Math.PI / 2;
  lowerTrim.position.y = 0.072;
  group.add(lowerTrim);

  // Dark satin seal gasket seated strictly inside the brass bezel lip
  const gasketMat = new THREE.MeshStandardMaterial({
    color: 0x1a1513,
    roughness: 0.72,
    metalness: 0.08,
  });
  const gasket = new THREE.Mesh(new THREE.TorusGeometry(seatR - 0.003, 0.006, 8, 40), gasketMat);
  gasket.rotation.x = Math.PI / 2;
  gasket.position.y = seatY + 0.003;
  group.add(gasket);

  // Curved antique engraved brass nameplate hugging the front waist of the walnut pedestal
  const plaqueTex = getBrassPlaqueTexture();
  const plaqueMat = new THREE.MeshStandardMaterial({
    map: plaqueTex,
    color: 0xf4e3b8,
    roughness: 0.28,
    metalness: 0.82,
    envMapIntensity: 1.15,
  });
  const plaqueArc = 0.56;
  const plaqueGeom = new THREE.CylinderGeometry(
    baseR * 0.884,
    baseR * 0.892,
    0.068,
    18,
    1,
    true,
    -plaqueArc * 0.5,
    plaqueArc,
  );
  const plaque = new THREE.Mesh(plaqueGeom, plaqueMat);
  plaque.position.y = 0.145;
  group.add(plaque);

  // Soft contact shadow disc resting flush on the walnut desk
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(64, 64, 18, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(10, 6, 4, 0.60)');
  sGrad.addColorStop(0.64, 'rgba(10, 6, 4, 0.25)');
  sGrad.addColorStop(1, 'rgba(10, 6, 4, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(baseR * 2.55, baseR * 2.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.002;
  group.add(contactShadow);

  // 2. Watertight Sculpted Snowy Floor strictly inside the crystal glass sphere
  const snowFloorMat = new THREE.MeshStandardMaterial({
    color: 0xf8fbff,
    vertexColors: true,
    roughness: 0.90,
    metalness: 0.01,
    envMapIntensity: 0.48,
    ...(!options.isSoftwareGl ? { bumpMap: getSnowSurfaceTexture(), bumpScale: 0.012 } : {}),
  });
  const snowFloorGeom = createInteriorSnowFloorGeometry(
    bezelSpec.snowRimRadius,
    seatY,
    SNOWGLOBE_DESK_PLACEMENT.miniatureScale,
  );
  const snowFloor = new THREE.Mesh(snowFloorGeom, snowFloorMat);
  group.add(snowFloor);

  // 3. Live Synchronized Miniature Sanctuary (Tree + Snowman + Snow Mound)
  const miniatureGroup = new THREE.Group();
  miniatureGroup.position.y = bezelSpec.miniatureGroundY;
  miniatureGroup.scale.setScalar(SNOWGLOBE_DESK_PLACEMENT.miniatureScale);
  group.add(miniatureGroup);

  const miniTree = createChristmasTreeRig({
    miniature: true,
    enableBump: !options.isSoftwareGl,
  });
  miniTree.group.position.set(
    SANCTUARY_LAYOUT.miniTreePos[0],
    SANCTUARY_LAYOUT.miniTreePos[1],
    SANCTUARY_LAYOUT.miniTreePos[2],
  );
  miniatureGroup.add(miniTree.group);

  const miniSnowman = createSnowmanRig({
    miniature: true,
    enableBump: !options.isSoftwareGl,
  });
  miniSnowman.group.position.set(
    SANCTUARY_LAYOUT.miniSnowmanPos[0],
    SANCTUARY_LAYOUT.miniSnowmanPos[1],
    SANCTUARY_LAYOUT.miniSnowmanPos[2],
  );
  miniSnowman.group.rotation.y = -0.22;
  miniatureGroup.add(miniSnowman.group);

  const miniMound = createSnowMoundRig({ miniature: true });
  miniMound.group.position.set(
    SANCTUARY_LAYOUT.miniMoundPos[0],
    SANCTUARY_LAYOUT.miniMoundPos[1],
    SANCTUARY_LAYOUT.miniMoundPos[2],
  );
  miniMound.group.scale.setScalar(0.64);
  miniatureGroup.add(miniMound.group);

  // Subtle warm backlight halo positioned BEHIND the miniature tree (never fogging out front pine needles)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gCtx = glowCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gGrad.addColorStop(0, 'rgba(255, 224, 152, 0.44)');
  gGrad.addColorStop(0.55, 'rgba(255, 202, 114, 0.14)');
  gGrad.addColorStop(1, 'rgba(255, 202, 114, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const innerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerGlowSprite = new THREE.Sprite(innerGlowMat);
  innerGlowSprite.position.set(-0.04, domeY - 0.04, -0.09);
  innerGlowSprite.scale.set(0.46, 0.46, 1);
  innerGlowSprite.renderOrder = 6;
  group.add(innerGlowSprite);

  // 4. Gently Swirling Miniature Snow Particles confined inside the Glass Sphere
  const flakeCount = options.flakeCount ?? (options.isSoftwareGl ? 68 : 115);
  const domeSnow = createDomeSnowField(flakeCount, domeR * 0.90, 4201);
  const snowGeom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(domeSnow.positions, 3);
  snowGeom.setAttribute('position', posAttr);

  const snowPointsMat = new THREE.PointsMaterial({
    map: getSnowflakeSpriteTexture(),
    size: 0.020,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    color: 0xffffff,
  });
  const snowPoints = new THREE.Points(snowGeom, snowPointsMat);
  snowPoints.position.y = domeY;
  snowPoints.renderOrder = 8;
  group.add(snowPoints);

  // 5. Crystal-Clear Blown Optical Glass Dome (truncated cleanly at brass seat — zero center haze!)
  const glassDomeGeom = new THREE.SphereGeometry(domeR, 48, 36, 0, Math.PI * 2, 0, bezelSpec.domeThetaLength);

  // Layer A: Subtle inner back-wall glass thickness & cool refraction rim (strictly at outer silhouette edge)
  const innerGlassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    uniforms: {
      uEdgeColor: { value: new THREE.Color(0x9ec5e8) },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * -normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uEdgeColor;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      void main() {
        float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewDir)), 0.0, 1.0);
        float thicknessRim = pow(1.0 - ndotv, 3.4);
        float alpha = thicknessRim * 0.24;
        gl_FragColor = vec4(uEdgeColor, alpha);
      }
    `,
  });
  const innerGlassDome = new THREE.Mesh(glassDomeGeom, innerGlassMat);
  innerGlassDome.position.y = domeY;
  innerGlassDome.renderOrder = 10;
  group.add(innerGlassDome);

  // Layer B: Crystal-clear front optical glass with sharp Schlick Fresnel edge, curved window reflection,
  // warm desk-lamp highlight, and delicate lower glass meniscus sheen — leaving the center 98% clear!
  const outerGlassMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uRimColor: { value: new THREE.Color(0xcce6ff) },
      uWarmHighlight: { value: new THREE.Color(0xfff4dd) },
      uHover: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;
      void main() {
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uRimColor;
      uniform vec3 uWarmHighlight;
      uniform float uHover;
      varying vec3 vNormalView;
      varying vec3 vViewDir;
      varying vec3 vLocalPos;

      void main() {
        vec3 N = normalize(vNormalView);
        vec3 V = normalize(vViewDir);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);

        // Crisp optical glass Fresnel: virtually invisible in the center so pine textures stay razor-sharp
        float fresnel = pow(1.0 - ndotv, 3.2);
        float fineRim = pow(1.0 - ndotv, 7.5);

        // Specular 1: Crisp curved studio window reflection arc along the upper-left glass curve (clear of tree topper)
        vec3 L1 = normalize(vec3(-0.78, 0.76, 0.28));
        vec3 H1 = normalize(L1 + V);
        float winArc = smoothstep(0.968, 0.994, dot(N, H1)) * 0.48;
        float winSoft = pow(max(0.0, dot(N, H1)), 52.0) * 0.16;

        // Specular 2: Warm golden desk-lamp catchlight on upper-right
        vec3 L2 = normalize(vec3(0.68, 0.58, 0.45));
        vec3 H2 = normalize(L2 + V);
        float lampGlint = pow(max(0.0, dot(N, H2)), 96.0) * 0.68;
        float lampGlow = pow(max(0.0, dot(N, H2)), 24.0) * 0.08;

        // Subtle curved glass meniscus reflection right above the brass seat collar
        float lowerBand = smoothstep(-0.18, -0.27, vLocalPos.y) * (1.0 - ndotv * 0.65) * 0.16;

        float baseTintAlpha = 0.012;
        float alpha = clamp(
          baseTintAlpha +
          fresnel * (0.42 + uHover * 0.22) +
          fineRim * 0.34 +
          winArc + winSoft +
          lampGlint + lampGlow +
          lowerBand,
          0.0,
          0.86
        );

        vec3 glassCol = mix(uRimColor, vec3(0.96, 0.99, 1.0), fineRim * 0.75 + winArc * 0.7);
        glassCol = mix(glassCol, uWarmHighlight, clamp(lampGlint * 0.92 + lampGlow * 0.7 + uHover * 0.32, 0.0, 1.0));
        gl_FragColor = vec4(glassCol, alpha);
      }
    `,
  });
  const glassDome = new THREE.Mesh(glassDomeGeom, outerGlassMat);
  glassDome.position.y = domeY;
  glassDome.renderOrder = 12;
  group.add(glassDome);

  // 6. Reliable Raycast Hit Proxy covering both glass sphere & wooden base
  const hitProxyMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0,
    depthWrite: false,
    colorWrite: false,
  });
  const hitProxy = new THREE.Mesh(new THREE.SphereGeometry(domeR * 1.12, 16, 12), hitProxyMat);
  hitProxy.position.y = domeY - 0.06;
  hitProxy.name = 'DeskSnowGlobeHitProxy';
  group.add(hitProxy);

  let shakeEnergy = 0.25;
  let hoverTarget = 0;
  let hoverCurrent = 0;
  let baseGlowOpacity = 0.18;
  let snowfallEnabled = true;
  let snowFade = 1;

  return {
    group,
    hitProxy,
    syncState(state: SnowGlobeState) {
      snowfallEnabled = state.snowfallEnabled;
      miniTree.syncState(state.tree);
      miniSnowman.syncState(state.snowman);
      miniMound.syncSnowmanStage(state.snowman.stage);
      baseGlowOpacity = 0.14 + miniTree.getLightIntensity() * 0.22;
    },
    triggerShake(strength = 1.0) {
      shakeEnergy = Math.min(1.35, Math.max(shakeEnergy, strength));
    },
    setHovered(hovered: boolean) {
      hoverTarget = hovered ? 1 : 0;
    },
    update(dt: number, elapsedSec: number) {
      shakeEnergy = Math.max(0, shakeEnergy - dt * 0.45);
      hoverCurrent += (hoverTarget - hoverCurrent) * Math.min(1, dt * 8);
      outerGlassMat.uniforms.uHover.value = hoverCurrent;

      const targetSnowFade = snowfallEnabled ? 1 : 0;
      snowFade += (targetSnowFade - snowFade) * Math.min(1, dt * 6.5);
      if (Math.abs(targetSnowFade - snowFade) < 0.005) {
        snowFade = targetSnowFade;
      }
      const snowVisible = snowFade > 0.01;
      snowPoints.visible = snowVisible;
      if (snowVisible) {
        snowPointsMat.opacity = 0.90 * snowFade;
        stepDomeSnowField(domeSnow, dt, elapsedSec, domeR * 0.90, shakeEnergy);
        posAttr.needsUpdate = true;
      }

      miniTree.update(elapsedSec);
      miniSnowman.update(elapsedSec, dt);
      miniMound.update(dt);

      const twinkle = 1 + Math.sin(elapsedSec * 2.2) * 0.08;
      innerGlowMat.opacity = Math.min(0.42, (baseGlowOpacity + hoverCurrent * 0.12) * twinkle);
    },
    dispose() {
      miniTree.dispose();
      miniSnowman.dispose();
      miniMound.dispose();
      baseMesh.geometry.dispose();
      walnutMat.dispose();
      feltPad.geometry.dispose();
      feltMat.dispose();
      collar.geometry.dispose();
      lowerTrim.geometry.dispose();
      brassMat.dispose();
      gasket.geometry.dispose();
      gasketMat.dispose();
      plaqueGeom.dispose();
      plaqueMat.dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
      shadowTex.dispose();
      snowFloorGeom.dispose();
      snowFloorMat.dispose();
      glowTex.dispose();
      innerGlowMat.dispose();
      snowGeom.dispose();
      snowPointsMat.dispose();
      glassDomeGeom.dispose();
      innerGlassMat.dispose();
      outerGlassMat.dispose();
      hitProxy.geometry.dispose();
      hitProxyMat.dispose();
    },
  };
}
