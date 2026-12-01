import * as THREE from 'three';
import {
  DIORAMA_BIRD_MOOD_PALETTES,
  DIORAMA_BIRD_SPECS,
  evaluateDioramaBirdPose,
  type DioramaBirdSpec,
} from './dioramaBirdsMath';
import type { WeatherLightingMood, WeatherOverlayMode } from './weatherOverlayMath';

export interface DioramaBirdsRig {
  group: THREE.Group;
  setMood: (mood: WeatherLightingMood) => void;
  setWeather: (mode: WeatherOverlayMode) => void;
  update: (elapsedSec: number) => void;
  disposables: Array<{ dispose: () => void }>;
}

interface BirdRuntime {
  spec: DioramaBirdSpec;
  root: THREE.Group;
  leftInnerWing: THREE.Group;
  leftOuterWing: THREE.Group;
  rightInnerWing: THREE.Group;
  rightOuterWing: THREE.Group;
  tailPivot: THREE.Group;
}

/**
 * Builds a sleek tapered avian body geometry along +Z using LatheGeometry.
 */
function createBirdBodyGeometry(): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.0005, -0.044), // tail root
    new THREE.Vector2(0.009, -0.032),
    new THREE.Vector2(0.0155, -0.012),
    new THREE.Vector2(0.0185, 0.008), // broad aerodynamic breast
    new THREE.Vector2(0.0145, 0.026),
    new THREE.Vector2(0.0095, 0.038), // neck taper
    new THREE.Vector2(0.0005, 0.044),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  // Orient lathe axis (+Y) forward along +Z
  geo.rotateX(Math.PI * 0.5);
  geo.scale(0.88, 0.78, 1.0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated inner wing panel extending along +X (mirror via scale.x = -1 for left wing).
 */
function createInnerWingGeometry(span: number, chord: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, chord * 0.48); // shoulder leading edge
  shape.quadraticCurveTo(span * 0.52, chord * 0.54, span, chord * 0.34); // wrist leading edge
  shape.lineTo(span, -chord * 0.28); // wrist trailing edge
  shape.quadraticCurveTo(span * 0.45, -chord * 0.46, 0, -chord * 0.42); // body trailing edge
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0042,
    bevelEnabled: true,
    bevelThickness: 0.0014,
    bevelSize: 0.0012,
    bevelSegments: 1,
  });
  // Lay wing flat in XZ plane (leading edge toward +Z, thickness along Y)
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -0.002, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a swept tapered outer primary-feather wingtip extending along +X from the wrist joint.
 */
function createOuterWingGeometry(span: number, chord: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, chord * 0.34); // wrist leading edge
  shape.quadraticCurveTo(span * 0.55, chord * 0.20, span, -chord * 0.08); // swept primary tip
  shape.lineTo(span * 0.84, -chord * 0.24); // subtle primary feather notch
  shape.quadraticCurveTo(span * 0.42, -chord * 0.34, 0, -chord * 0.28); // wrist trailing edge
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0032,
    bevelEnabled: true,
    bevelThickness: 0.001,
    bevelSize: 0.001,
    bevelSegments: 1,
  });
  geo.rotateX(-Math.PI * 0.5);
  geo.translate(0, -0.0016, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a fanned avian tail wedge extending toward -Z from the rump.
 */
function createBirdTailGeometry(isEagle: boolean): THREE.BufferGeometry {
  const len = isEagle ? 0.044 : 0.036;
  const halfSpread = isEagle ? 0.025 : 0.018;
  const shape = new THREE.Shape();
  shape.moveTo(-0.006, 0);
  shape.lineTo(-halfSpread, -len);
  // Subtle gull fork vs rounded eagle fan
  shape.quadraticCurveTo(0, isEagle ? -len * 1.14 : -len * 0.82, halfSpread, -len);
  shape.lineTo(0.006, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.003,
    bevelEnabled: false,
  });
  geo.rotateX(Math.PI * 0.5);
  geo.translate(0, 0.0015, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a flock of 6 articulated, dynamically flapping and banking 3D birds (Aegean gulls
 * and soaring Anatolian eagles) circling gracefully in the sky enclosure above the Troy diorama.
 */
export function createDioramaBirdsRig(): DioramaBirdsRig {
  const group = new THREE.Group();
  group.name = 'troy-diorama-birds';
  const disposables: Array<{ dispose: () => void }> = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposables.push(m);
    return m;
  };

  const initialPal = DIORAMA_BIRD_MOOD_PALETTES.lamp;

  // Shared PBR plumage materials with varied roughness between matte feathers & glossy beak/eyes
  const gullBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPal.gullBodyHex,
      emissive: new THREE.Color(initialPal.gullBodyHex),
      emissiveIntensity: 0.16,
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const gullTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPal.gullWingTipHex,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );
  const eagleBodyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPal.eagleBodyHex,
      roughness: 0.84,
      metalness: 0.04,
    }),
  );
  const eagleTipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPal.eagleWingTipHex,
      roughness: 0.88,
      metalness: 0.05,
    }),
  );
  const beakMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: initialPal.beakHex,
      roughness: 0.36,
      metalness: 0.12,
    }),
  );
  const eyeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x121010,
      roughness: 0.14,
      metalness: 0.2,
    }),
  );

  // Shared sculpted geometries per species
  const bodyGeo = trackGeo(createBirdBodyGeometry());
  const headGeo = trackGeo(new THREE.SphereGeometry(0.0125, 10, 8));
  const beakGeo = trackGeo(new THREE.ConeGeometry(0.0044, 0.017, 6));
  beakGeo.rotateX(Math.PI * 0.5);
  const eyeGeo = trackGeo(new THREE.SphereGeometry(0.0024, 6, 5));

  const gullInnerSpan = 0.044;
  const gullInnerWingGeo = trackGeo(createInnerWingGeometry(gullInnerSpan, 0.032));
  const gullOuterWingGeo = trackGeo(createOuterWingGeometry(0.046, 0.028));
  const gullTailGeo = trackGeo(createBirdTailGeometry(false));

  const eagleInnerSpan = 0.052;
  const eagleInnerWingGeo = trackGeo(createInnerWingGeometry(eagleInnerSpan, 0.044));
  const eagleOuterWingGeo = trackGeo(createOuterWingGeometry(0.050, 0.038));
  const eagleTailGeo = trackGeo(createBirdTailGeometry(true));

  const birds: BirdRuntime[] = [];

  for (const spec of DIORAMA_BIRD_SPECS) {
    const isEagle = spec.species === 'eagle';
    const mainMat = isEagle ? eagleBodyMat : gullBodyMat;
    const tipMat = isEagle ? eagleTipMat : gullTipMat;
    const innerSpan = isEagle ? eagleInnerSpan : gullInnerSpan;
    const innerGeo = isEagle ? eagleInnerWingGeo : gullInnerWingGeo;
    const outerGeo = isEagle ? eagleOuterWingGeo : gullOuterWingGeo;
    const tailGeo = isEagle ? eagleTailGeo : gullTailGeo;

    const birdRoot = new THREE.Group();
    birdRoot.name = spec.id;
    birdRoot.scale.setScalar(spec.scale);

    // 1. Sculpted aerodynamic body
    const body = new THREE.Mesh(bodyGeo, mainMat);
    birdRoot.add(body);

    // 2. Head, pointed golden beak & glossy eye beads
    const head = new THREE.Mesh(headGeo, mainMat);
    head.position.set(0, 0.006, 0.042);
    head.scale.set(0.9, 0.92, 1.15);
    birdRoot.add(head);

    const beak = new THREE.Mesh(beakGeo, beakMat);
    beak.position.set(0, 0.0045, 0.058);
    birdRoot.add(beak);

    for (const side of [-1, 1] as const) {
      const eye = new THREE.Mesh(eyeGeo, eyeMat);
      eye.position.set(side * 0.0085, 0.009, 0.046);
      birdRoot.add(eye);
    }

    // 3. Articulated forked/fanned tail pivot
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.001, -0.036);
    const tailMesh = new THREE.Mesh(tailGeo, isEagle ? tipMat : mainMat);
    tailPivot.add(tailMesh);
    birdRoot.add(tailPivot);

    // 4. Right two-jointed wing (+X)
    const rightInnerWing = new THREE.Group();
    rightInnerWing.position.set(0.009, 0.004, 0.006);
    const rInnerMesh = new THREE.Mesh(innerGeo, mainMat);
    rightInnerWing.add(rInnerMesh);

    const rightOuterWing = new THREE.Group();
    rightOuterWing.position.set(innerSpan, 0, 0);
    const rOuterMesh = new THREE.Mesh(outerGeo, tipMat);
    rightOuterWing.add(rOuterMesh);
    rightInnerWing.add(rightOuterWing);
    birdRoot.add(rightInnerWing);

    // 5. Left two-jointed wing (-X, cleanly mirrored)
    const leftInnerWing = new THREE.Group();
    leftInnerWing.position.set(-0.009, 0.004, 0.006);
    const lInnerMesh = new THREE.Mesh(innerGeo, mainMat);
    lInnerMesh.scale.x = -1;
    leftInnerWing.add(lInnerMesh);

    const leftOuterWing = new THREE.Group();
    leftOuterWing.position.set(-innerSpan, 0, 0);
    const lOuterMesh = new THREE.Mesh(outerGeo, tipMat);
    lOuterMesh.scale.x = -1;
    leftOuterWing.add(lOuterMesh);
    leftInnerWing.add(leftOuterWing);
    birdRoot.add(leftInnerWing);

    group.add(birdRoot);
    birds.push({
      spec,
      root: birdRoot,
      leftInnerWing,
      leftOuterWing,
      rightInnerWing,
      rightOuterWing,
      tailPivot,
    });
  }

  let activeWeather: WeatherOverlayMode = 'none';

  const setMood = (mood: WeatherLightingMood) => {
    const pal = DIORAMA_BIRD_MOOD_PALETTES[mood];
    gullBodyMat.color.setHex(pal.gullBodyHex);
    gullBodyMat.emissive.setHex(pal.gullBodyHex);
    gullBodyMat.emissiveIntensity = mood === 'daylight' ? 0.22 : mood === 'twilight' ? 0.14 : 0.16;
    gullTipMat.color.setHex(pal.gullWingTipHex);
    eagleBodyMat.color.setHex(pal.eagleBodyHex);
    eagleTipMat.color.setHex(pal.eagleWingTipHex);
    beakMat.color.setHex(pal.beakHex);
  };

  const setWeather = (mode: WeatherOverlayMode) => {
    activeWeather = mode;
  };

  const update = (elapsedSec: number) => {
    for (let i = 0; i < birds.length; i++) {
      const b = birds[i];
      const pose = evaluateDioramaBirdPose(b.spec, elapsedSec, activeWeather);
      b.root.position.set(pose.x, pose.y, pose.z);
      b.root.rotation.order = 'YXZ';
      b.root.rotation.set(pose.pitch, pose.yaw, pose.roll);

      // Right wing lifts with +Z rotation; left wing lifts symmetrically with -Z rotation
      b.rightInnerWing.rotation.z = pose.innerWingAngle;
      b.rightOuterWing.rotation.z = pose.outerWingAngle;
      b.leftInnerWing.rotation.z = -pose.innerWingAngle;
      b.leftOuterWing.rotation.z = -pose.outerWingAngle;
      b.tailPivot.rotation.x = pose.tailPitch;
    }
  };

  // Place flock in clean initial formation on frame 0
  update(0);

  return {
    group,
    setMood,
    setWeather,
    update,
    disposables,
  };
}
