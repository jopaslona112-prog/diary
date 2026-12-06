import * as THREE from 'three';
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
 * Handcrafted walnut-and-brass glass snow globe sitting on the desk to the right
 * of the chibi plush figurine. Renders a live 1:1 synchronized miniature of the
 * user's decorated Christmas tree and customized snowman inside a crystal glass dome.
 */
export function createDeskSnowGlobeRig(options: { isSoftwareGl: boolean }): DeskSnowGlobeRig {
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

  // 1. Turned Walnut Pedestal Base (LatheGeometry with decorative stepped moldings)
  const baseProfile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(baseR * 1.04, 0.0),
    new THREE.Vector2(baseR * 1.05, 0.025),
    new THREE.Vector2(baseR * 0.99, 0.055),
    new THREE.Vector2(baseR * 0.92, 0.088),
    new THREE.Vector2(baseR * 0.89, 0.145),
    new THREE.Vector2(baseR * 0.95, 0.178),
    new THREE.Vector2(baseR * 0.92, 0.212),
    new THREE.Vector2(baseR * 0.84, 0.228),
    new THREE.Vector2(0.0, 0.228),
  ];
  const walnutMat = new THREE.MeshStandardMaterial({
    color: 0x3b2416,
    roughness: 0.42,
    metalness: 0.08,
  });
  const baseMesh = new THREE.Mesh(new THREE.LatheGeometry(baseProfile, 36), walnutMat);
  baseMesh.castShadow = !options.isSoftwareGl;
  baseMesh.receiveShadow = !options.isSoftwareGl;
  group.add(baseMesh);

  // Antique brass collar bezel where the glass dome seats into the wood base
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4ad5a,
    roughness: 0.28,
    metalness: 0.84,
  });
  const collar = new THREE.Mesh(new THREE.TorusGeometry(baseR * 0.905, 0.016, 12, 36), brassMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.218;
  group.add(collar);

  // Small curved brass nameplate on the front of the base
  const plaque = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.056, 0.016), brassMat);
  plaque.position.set(0, 0.115, baseR * 0.915);
  plaque.rotation.x = -0.08;
  group.add(plaque);

  // Soft contact shadow disc resting flush on the walnut desk
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 128;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext('2d')!;
  const sGrad = sCtx.createRadialGradient(64, 64, 18, 64, 64, 62);
  sGrad.addColorStop(0, 'rgba(10, 6, 4, 0.56)');
  sGrad.addColorStop(0.65, 'rgba(10, 6, 4, 0.24)');
  sGrad.addColorStop(1, 'rgba(10, 6, 4, 0)');
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(baseR * 2.55, baseR * 2.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.004;
  group.add(contactShadow);

  // 2. Interior Snowy Floor Mound inside the glass sphere
  const snowFloorMat = new THREE.MeshStandardMaterial({
    color: 0xeef4fb,
    roughness: 0.88,
    metalness: 0.02,
    bumpMap: getSnowSurfaceTexture(),
    bumpScale: 0.012,
  });
  const snowFloor = new THREE.Mesh(new THREE.SphereGeometry(domeR * 0.89, 28, 16), snowFloorMat);
  snowFloor.scale.set(1, 0.24, 1);
  snowFloor.position.y = SNOWGLOBE_DESK_PLACEMENT.miniatureFloorY + 0.008;
  group.add(snowFloor);

  // 3. Live Synchronized Miniature Sanctuary (Tree + Snowman + Snow Mound)
  const miniatureGroup = new THREE.Group();
  miniatureGroup.position.y = SNOWGLOBE_DESK_PLACEMENT.miniatureFloorY + 0.072;
  miniatureGroup.scale.setScalar(SNOWGLOBE_DESK_PLACEMENT.miniatureScale);
  group.add(miniatureGroup);

  const miniTree = createChristmasTreeRig({ miniature: true });
  miniTree.group.position.set(
    SANCTUARY_LAYOUT.miniTreePos[0],
    SANCTUARY_LAYOUT.miniTreePos[1],
    SANCTUARY_LAYOUT.miniTreePos[2],
  );
  miniatureGroup.add(miniTree.group);

  const miniSnowman = createSnowmanRig({ miniature: true });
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
  miniMound.group.scale.setScalar(0.68);
  miniatureGroup.add(miniMound.group);

  // Soft warm miniature glow sprite inside the dome (zero extra PointLight shader cost on the study room)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 64;
  glowCanvas.height = 64;
  const gCtx = glowCanvas.getContext('2d')!;
  const gGrad = gCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  gGrad.addColorStop(0, 'rgba(255, 224, 152, 0.52)');
  gGrad.addColorStop(0.5, 'rgba(255, 206, 120, 0.16)');
  gGrad.addColorStop(1, 'rgba(255, 206, 120, 0)');
  gCtx.fillStyle = gGrad;
  gCtx.fillRect(0, 0, 64, 64);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  const innerGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const innerGlowSprite = new THREE.Sprite(innerGlowMat);
  innerGlowSprite.position.set(0, domeY - 0.02, 0.02);
  innerGlowSprite.scale.set(0.56, 0.56, 1);
  innerGlowSprite.renderOrder = 7;
  group.add(innerGlowSprite);

  // 4. Gently Swirling Miniature Snow Particles inside the Glass Sphere
  const flakeCount = options.isSoftwareGl ? 68 : 115;
  const domeSnow = createDomeSnowField(flakeCount, domeR * 0.94, 4201);
  const snowGeom = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(domeSnow.positions, 3);
  snowGeom.setAttribute('position', posAttr);

  const snowPointsMat = new THREE.PointsMaterial({
    map: getSnowflakeSpriteTexture(),
    size: 0.022,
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

  // 5. Crystal-Clear Optical Glass Dome
  // Uses clear specular low-opacity glass + optical Fresnel rim shell so the
  // miniature decorated tree & snowman stay crisp and unmistakably visible.
  const glassDomeGeom = new THREE.SphereGeometry(domeR, 32, 24);
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xeaf4ff,
    transparent: true,
    opacity: 0.2,
    roughness: 0.06,
    metalness: 0.12,
    envMapIntensity: 1.55,
    depthWrite: false,
  });
  const glassDome = new THREE.Mesh(glassDomeGeom, glassMat);
  glassDome.position.y = domeY;
  glassDome.renderOrder = 12;
  group.add(glassDome);

  // Delicate glossy highlight specular arc rim (Fresnel-like optical glass edge)
  const rimMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    uniforms: {
      uColor: { value: new THREE.Color(0xdcf0ff) },
      uHover: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormalView = normalize(normalMatrix * normal);
        vViewPos = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uHover;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        float ndotv = clamp(dot(normalize(vNormalView), normalize(vViewPos)), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 2.75);
        float specSpot = pow(max(0.0, dot(reflect(-normalize(vec3(-0.45, 0.72, 0.52)), normalize(vNormalView)), normalize(vViewPos))), 28.0);
        float alpha = clamp(fresnel * (0.46 + uHover * 0.24) + specSpot * 0.55, 0.0, 0.78);
        vec3 col = mix(uColor, vec3(1.0, 0.96, 0.88), specSpot * 0.65 + uHover * 0.22);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
  const glassRim = new THREE.Mesh(new THREE.SphereGeometry(domeR * 1.004, 30, 22), rimMat);
  glassRim.position.y = domeY;
  glassRim.renderOrder = 13;
  group.add(glassRim);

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
  let baseGlowOpacity = 0.26;

  return {
    group,
    hitProxy,
    syncState(state: SnowGlobeState) {
      miniTree.syncState(state.tree);
      miniSnowman.syncState(state.snowman);
      miniMound.syncSnowmanStage(state.snowman.stage);
      baseGlowOpacity = 0.22 + miniTree.getLightIntensity() * 0.52;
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
      rimMat.uniforms.uHover.value = hoverCurrent;

      stepDomeSnowField(domeSnow, dt, elapsedSec, domeR * 0.94, shakeEnergy);
      posAttr.needsUpdate = true;

      miniTree.update(elapsedSec);
      miniSnowman.update(elapsedSec, dt);
      miniMound.update(dt);

      const twinkle = 1 + Math.sin(elapsedSec * 2.2) * 0.08;
      innerGlowMat.opacity = Math.min(0.85, (baseGlowOpacity + hoverCurrent * 0.16) * twinkle);
    },
    dispose() {
      miniTree.dispose();
      miniSnowman.dispose();
      miniMound.dispose();
      baseMesh.geometry.dispose();
      walnutMat.dispose();
      collar.geometry.dispose();
      plaque.geometry.dispose();
      brassMat.dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
      shadowTex.dispose();
      snowFloor.geometry.dispose();
      snowFloorMat.dispose();
      glowTex.dispose();
      innerGlowMat.dispose();
      snowGeom.dispose();
      snowPointsMat.dispose();
      glassDomeGeom.dispose();
      glassMat.dispose();
      glassRim.geometry.dispose();
      rimMat.dispose();
      hitProxy.geometry.dispose();
      hitProxyMat.dispose();
    },
  };
}
