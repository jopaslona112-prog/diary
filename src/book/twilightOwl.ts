import * as THREE from 'three';
import {
  evaluateTwilightOwlPose,
  stepTwilightOwlState,
  type OwlFlightStateData,
  type TwilightOwlState,
} from './twilightOwlMath';

export interface TwilightOwlRig {
  group: THREE.Group;
  setTwilightActive: (active: boolean) => void;
  update: (dt: number, elapsedSec: number) => TwilightOwlState;
  getState: () => TwilightOwlState;
  disposables: Array<{ dispose: () => void }>;
}

/**
 * Generates a procedural Canvas2D barred snowy-slate owl plumage texture in SRGBColorSpace:
 * mottled umber/charcoal upper mantle, pale silvery-cream breast, and delicate horizontal barring.
 */
function createOwlPlumageTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Soft twilight owl plumage base (warm taupe-grey upper back fading to pale cream chest)
  const baseGrad = ctx.createLinearGradient(0, 0, 0, h);
  baseGrad.addColorStop(0.0, '#6a5b50');
  baseGrad.addColorStop(0.32, '#8b7b6e');
  baseGrad.addColorStop(0.66, '#d9cfc2');
  baseGrad.addColorStop(1.0, '#efe6d8');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Scalloped horizontal owl feather barring across chest and mantle
  for (let row = 0; row < 18; row++) {
    const y = 14 + row * 13;
    const isLower = row > 7;
    ctx.strokeStyle = isLower ? 'rgba(64, 50, 42, 0.42)' : 'rgba(42, 32, 26, 0.48)';
    ctx.lineWidth = isLower ? 2.1 : 2.6;
    const cols = 10;
    const stepX = w / cols;
    const offsetX = (row % 2) * (stepX * 0.5);
    for (let c = -1; c <= cols; c++) {
      const cx = c * stepX + offsetX;
      ctx.beginPath();
      ctx.arc(cx, y, stepX * 0.46, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
    }
  }

  // Subtle snowy-white feather speckle highlights
  for (let i = 0; i < 420; i++) {
    const px = (i * 73 + 11) % w;
    const py = (i * 127 + 7) % h;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 248, 236, 0.24)' : 'rgba(34, 26, 22, 0.18)';
    ctx.fillRect(px, py, 2, 4);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Generates a luminous radiant golden-amber radial bloom texture for the owl's glowing eye.
 */
function createOwlEyeGlowTexture(): THREE.CanvasTexture {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const c = size * 0.5;

  const grad = ctx.createRadialGradient(c, c, 1, c, c, c);
  grad.addColorStop(0.0, 'rgba(255, 236, 140, 0.95)');
  grad.addColorStop(0.24, 'rgba(255, 192, 48, 0.72)');
  grad.addColorStop(0.54, 'rgba(255, 142, 18, 0.24)');
  grad.addColorStop(1.0, 'rgba(255, 110, 10, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Delicate crisp 4-point star glint centered on the glowing eye
  ctx.save();
  ctx.translate(c, c);
  ctx.fillStyle = 'rgba(255, 246, 196, 0.58)';
  ctx.beginPath();
  ctx.moveTo(0, -c * 0.44);
  ctx.quadraticCurveTo(2.0, -2.0, c * 0.44, 0);
  ctx.quadraticCurveTo(2.0, 2.0, 0, c * 0.44);
  ctx.quadraticCurveTo(-2.0, 2.0, -c * 0.44, 0);
  ctx.quadraticCurveTo(-2.0, -2.0, 0, -c * 0.44);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a broad, softly rounded sculpted owl wing extending along +X (mirrored for left wing).
 */
function createOwlWingGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.06); // shoulder top
  shape.quadraticCurveTo(0.18, 0.10, 0.36, 0.04); // broad arched leading edge
  shape.quadraticCurveTo(0.45, 0.01, 0.46, -0.05); // rounded owl wingtip
  shape.lineTo(0.41, -0.09); // notched primary feathers
  shape.lineTo(0.35, -0.12);
  shape.quadraticCurveTo(0.18, -0.15, 0, -0.12); // trailing edge back to torso
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -0.011, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a heart-shaped owl facial ruff disc framing the glowing eyes and hooked beak.
 */
function createFacialDiscGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.062);
  shape.bezierCurveTo(0.058, -0.068, 0.095, -0.018, 0.088, 0.036);
  shape.bezierCurveTo(0.082, 0.078, 0.026, 0.072, 0, 0.036);
  shape.bezierCurveTo(-0.026, 0.072, -0.082, 0.078, -0.088, 0.036);
  shape.bezierCurveTo(-0.095, -0.018, -0.058, -0.068, 0, -0.062);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  geo.computeVertexNormals();
  return geo;
}

/**
 * Assembles the sculptural 12-part procedural 3D twilight owl pivoted strictly at bottom-center
 * (talons at y = 0) so it swoops across the winter courtyard, folds its wings snugly atop the
 * outdoor streetlamp hood, swivels its head inquisitively, and gleams with a luminous glowing eye.
 */
export function createTwilightOwlRig(): TwilightOwlRig {
  const group = new THREE.Group();
  group.name = 'twilight-courtyard-owl';
  group.visible = false;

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

  // All outdoor courtyard materials use fog: false so room fog never washes out the owl
  const plumageTex = trackTex(createOwlPlumageTexture());
  const eyeGlowTex = trackTex(createOwlEyeGlowTexture());

  const bodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbbaea2,
      map: plumageTex,
      emissive: new THREE.Color(0x30293d),
      emissiveIntensity: 0.36,
      roughness: 0.88,
      metalness: 0.02,
      fog: false,
    }),
  );

  const wingMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x5c4e46,
      map: plumageTex,
      emissive: new THREE.Color(0x231e30),
      emissiveIntensity: 0.34,
      roughness: 0.88,
      metalness: 0.03,
      fog: false,
    }),
  );

  const chestDownMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xe6d8c3,
      emissive: new THREE.Color(0x7c5d38), // warm golden bounce from the streetlamp directly below!
      emissiveIntensity: 0.38,
      roughness: 0.90,
      metalness: 0.0,
      fog: false,
    }),
  );

  const facialDiscMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xd6c9ba,
      emissive: new THREE.Color(0x3a3448),
      emissiveIntensity: 0.32,
      roughness: 0.86,
      metalness: 0.0,
      fog: false,
    }),
  );

  const darkAccentMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e1715,
      emissive: new THREE.Color(0x100c12),
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.14,
      fog: false,
    }),
  );

  const talonMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x6e5942,
      emissive: new THREE.Color(0x3a2c1c),
      emissiveIntensity: 0.35,
      roughness: 0.56,
      metalness: 0.12,
      fog: false,
    }),
  );

  // Luminous glowing golden-amber eye iris (MeshBasicMaterial guarantees crisp twilight brilliance)
  const glowingIrisMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffd638,
      fog: false,
    }),
  );
  const pupilMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0x100904,
      fog: false,
    }),
  );
  const glintMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      fog: false,
    }),
  );
  const eyeHaloMat = trackMat(
    new THREE.SpriteMaterial({
      map: eyeGlowTex,
      color: 0xffbe2e,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    }),
  );

  // Inner body group scaled comfortably (~0.52 tall when perched — crisp & unmistakable through the window!)
  const owlModel = new THREE.Group();
  owlModel.scale.setScalar(1.18);
  group.add(owlModel);

  // 1. Primary Silhouette: Plump sculpted owl body (LatheGeometry, y = 0.03..0.33)
  const bodyPts: THREE.Vector2[] = [
    new THREE.Vector2(0.002, 0.028),
    new THREE.Vector2(0.068, 0.056),
    new THREE.Vector2(0.106, 0.125),
    new THREE.Vector2(0.114, 0.195), // full snowy chest
    new THREE.Vector2(0.098, 0.268),
    new THREE.Vector2(0.072, 0.318), // shoulders / neck
    new THREE.Vector2(0.002, 0.332),
  ];
  const bodyMesh = new THREE.Mesh(trackGeo(new THREE.LatheGeometry(bodyPts, 16)), bodyMat);
  bodyMesh.scale.set(0.95, 1.0, 1.06);
  owlModel.add(bodyMesh);

  // Soft warm lantern-lit breast plumage overlay facing forward (+Z)
  const breastMesh = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(0.094, 14, 12, -Math.PI * 0.45, Math.PI * 0.9)),
    chestDownMat,
  );
  breastMesh.position.set(0, 0.175, 0.026);
  breastMesh.scale.set(0.92, 1.12, 0.92);
  owlModel.add(breastMesh);

  // 2. Layered fanned tail feathers angling gently down behind the streetlamp hood (-Z)
  const tailShape = new THREE.Shape();
  tailShape.moveTo(-0.044, 0);
  tailShape.lineTo(-0.068, -0.155);
  tailShape.quadraticCurveTo(0, -0.18, 0.068, -0.155);
  tailShape.lineTo(0.044, 0);
  tailShape.closePath();
  const tailGeo = trackGeo(
    new THREE.ExtrudeGeometry(tailShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 1,
    }),
  );
  const tailMesh = new THREE.Mesh(tailGeo, wingMat);
  tailMesh.position.set(0, 0.095, -0.078);
  tailMesh.rotation.x = -0.34;
  owlModel.add(tailMesh);

  // 3. Gripping talons resting flush at y = 0 atop the snowy streetlamp cap
  const toeGeo = trackGeo(new THREE.CapsuleGeometry(0.009, 0.032, 4, 6));
  for (const side of [-1, 1] as const) {
    const foot = new THREE.Group();
    foot.position.set(side * 0.044, 0.014, 0.018);
    for (const spread of [-0.34, 0, 0.34]) {
      const toe = new THREE.Mesh(toeGeo, talonMat);
      toe.rotation.x = Math.PI * 0.46;
      toe.rotation.z = spread;
      toe.position.set(Math.sin(spread) * 0.016, 0, 0.016);
      foot.add(toe);
    }
    owlModel.add(foot);
  }

  // 4. Articulated Left & Right Broad Feathered Wings
  const wingGeo = trackGeo(createOwlWingGeometry());

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.092, 0.245, -0.004);
  const rightWingMesh = new THREE.Mesh(wingGeo, wingMat);
  rightWingPivot.add(rightWingMesh);
  owlModel.add(rightWingPivot);

  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.092, 0.245, -0.004);
  const leftWingMesh = new THREE.Mesh(wingGeo, wingMat);
  leftWingMesh.scale.x = -1;
  leftWingPivot.add(leftWingMesh);
  owlModel.add(leftWingPivot);

  // 5. Articulated Head Group with facial ruff, twin ear tufts, hooked beak & glowing golden-amber eye(s)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.345, 0.014);
  owlModel.add(headGroup);

  const skull = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.096, 16, 14)), bodyMat);
  skull.scale.set(1.06, 0.94, 0.98);
  headGroup.add(skull);

  const facialDisc = new THREE.Mesh(trackGeo(createFacialDiscGeometry()), facialDiscMat);
  facialDisc.position.set(0, -0.004, 0.072);
  headGroup.add(facialDisc);

  // Expressive swept-back Eurasian eagle-owl ear tufts
  const tuftGeo = trackGeo(new THREE.ConeGeometry(0.022, 0.088, 7));
  for (const side of [-1, 1] as const) {
    const tuft = new THREE.Mesh(tuftGeo, wingMat);
    tuft.position.set(side * 0.068, 0.084, 0.016);
    tuft.rotation.z = -side * 0.44;
    tuft.rotation.x = -0.22;
    headGroup.add(tuft);
  }

  // Curved dark hooked owl beak
  const beak = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.018, 0.048, 7)), darkAccentMat);
  beak.position.set(0, -0.022, 0.104);
  beak.rotation.x = Math.PI * 0.72;
  headGroup.add(beak);

  // Glowing golden-amber owl eyes (vivid emissive iris + dark socket rim + pupil + crisp golden halo)
  const socketGeo = trackGeo(new THREE.TorusGeometry(0.030, 0.008, 8, 16));
  const irisGeo = trackGeo(new THREE.SphereGeometry(0.025, 12, 10));
  const pupilGeo = trackGeo(new THREE.SphereGeometry(0.013, 10, 8));
  const glintGeo = trackGeo(new THREE.SphereGeometry(0.0055, 6, 6));

  const eyeGroups: THREE.Group[] = [];
  const eyeHalos: THREE.Sprite[] = [];

  for (const side of [-1, 1] as const) {
    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(side * 0.044, 0.012, 0.086);
    eyeGrp.rotation.y = side * 0.14;

    const socket = new THREE.Mesh(socketGeo, darkAccentMat);
    socket.position.z = 0.005;
    eyeGrp.add(socket);

    const iris = new THREE.Mesh(irisGeo, glowingIrisMat);
    iris.scale.set(1.0, 1.0, 0.68);
    eyeGrp.add(iris);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.position.set(0, 0, 0.013);
    pupil.scale.set(0.84, 1.08, 0.55);
    eyeGrp.add(pupil);

    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(0.006, 0.007, 0.019);
    eyeGrp.add(glint);

    // Focused golden-amber halo gleaming cleanly around each eye without obscuring the head silhouette
    const halo = new THREE.Sprite(eyeHaloMat);
    halo.position.set(0, 0, 0.028);
    const baseHaloSize = side === -1 ? 0.125 : 0.098;
    halo.scale.set(baseHaloSize, baseHaloSize, 1);
    halo.renderOrder = 5;
    eyeGrp.add(halo);

    headGroup.add(eyeGrp);
    eyeGroups.push(eyeGrp);
    eyeHalos.push(halo);
  }

  let flightState: OwlFlightStateData = {
    state: 'away',
    flightProgress: 0,
    targetTwilight: false,
  };
  let twilightActive = false;

  const setTwilightActive = (active: boolean) => {
    twilightActive = active;
  };

  const update = (dt: number, elapsedSec: number): TwilightOwlState => {
    flightState = stepTwilightOwlState(flightState, twilightActive, dt);
    const pose = evaluateTwilightOwlPose(flightState, elapsedSec);

    group.visible = pose.visible;
    if (!pose.visible) {
      return pose.state;
    }

    group.position.set(pose.x, pose.y, pose.z);
    group.rotation.order = 'YXZ';
    group.rotation.set(pose.pitch, pose.yaw, pose.roll);

    // Smoothly transition wings between wide soaring/flapping and sleek folded perch
    const fold = pose.wingFold;
    const flap = pose.wingFlapAngle;
    const rightFoldZ = -1.36; // folded snugly downward along body flank
    const rightFoldY = -0.34; // tucked neatly back around body curve

    rightWingPivot.rotation.z = flap * (1 - fold) + rightFoldZ * fold;
    rightWingPivot.rotation.y = rightFoldY * fold;
    rightWingPivot.scale.set(1 - fold * 0.28, 1, 1);

    leftWingPivot.rotation.z = -flap * (1 - fold) - rightFoldZ * fold;
    leftWingPivot.rotation.y = -rightFoldY * fold;
    leftWingPivot.scale.set(1 - fold * 0.28, 1, 1);

    // Expressive nocturnal owl head turn & subtle blink
    headGroup.rotation.y = pose.headYaw;
    headGroup.rotation.z = pose.headTilt;

    const blinkScaleY = 0.08 + 0.92 * pose.eyeOpenFactor;
    for (let i = 0; i < eyeGroups.length; i++) {
      eyeGroups[i].scale.y = blinkScaleY;
    }

    // Glowing eye luminance & refined golden twilight halo shimmer (keeps owl face & ear tufts razor-sharp)
    const glow = pose.eyeGlowIntensity;
    eyeHaloMat.opacity = Math.min(0.82, glow * 0.72);
    const s0 = (0.118 + glow * 0.024) * (0.35 + 0.65 * pose.eyeOpenFactor);
    const s1 = (0.094 + glow * 0.018) * (0.35 + 0.65 * pose.eyeOpenFactor);
    eyeHalos[0].scale.set(s0, s0, 1);
    eyeHalos[1].scale.set(s1, s1, 1);

    return pose.state;
  };

  return {
    group,
    setTwilightActive,
    update,
    getState: () => flightState.state,
    disposables,
  };
}
