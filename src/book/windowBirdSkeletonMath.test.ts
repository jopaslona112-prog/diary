import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDirectPetStroke,
  classifyBirdPetZone,
  computeWingFeatherLayerLayout,
  createAvianSkeletonAnimState,
  createDirectPettingState,
  endDirectPetStroke,
  evaluateAvianSkeletalPose,
  evaluateAvianVocalMimicry,
  evaluateBilateralFootClearance,
  evaluateToeContactKinematics,
  evaluateWingFlankClearance,
  getArticulatedToeSpecs,
  setAvianCursorLookTarget,
  solveArticulatedToePose,
  solvePerchLegIK,
  stepAvianSkeletonAnim,
  stepDirectPettingState,
  triggerAvianInteractionExpression,
  type BirdInteractionKind,
} from './windowBirdSkeletonMath';
import {
  BIRD_LOCAL_BOWL_RIM_RADIUS,
  BIRD_LOCAL_MAIN_PERCH_RADIUS,
  BIRD_LOCAL_SWING_BAR_RADIUS,
} from './windowBirdFlightMath';

test('perch-locked 2-bone avian leg IK keeps feet anchored while pelvis crouches and sways', () => {
  const rest = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0);
  const crouch = solvePerchLegIK(1, 0.022, 0.056, 0.005, -0.012, 0.002, 0);

  // Foot stays strictly locked on top of wooden dowel during crouch
  assert.equal(rest.footPos[0], crouch.footPos[0]);
  assert.equal(rest.footPos[1], crouch.footPos[1]);
  assert.equal(rest.footPos[2], crouch.footPos[2]);

  // Intertarsal ankle sits behind both hip and foot (authentic avian Z-stance)
  assert.ok(rest.anklePos[2] < rest.hipPos[2]);
  assert.ok(rest.anklePos[2] < rest.footPos[2]);
  assert.ok(crouch.anklePos[2] < crouch.hipPos[2]);

  // Crouching bends the ankle further back/tighter (larger magnitude bend)
  assert.ok(crouch.anklePos[2] < rest.anklePos[2]);
  assert.ok(Math.abs(crouch.thighRoll) > 0.01);
  assert.ok(Number.isFinite(crouch.thighPitch) && Number.isFinite(crouch.anklePitch));
});

test('surface-adaptive toes curl around round wooden perches and flatten horizontally on the flat cage floor', () => {
  for (const footType of ['anisodactyl', 'zygodactyl'] as const) {
    const specs = getArticulatedToeSpecs(1, footType);
    assert.equal(specs.length, 4);
    for (const spec of specs) {
      const perched = solveArticulatedToePose(spec, 0, 0, 0);
      const flat = solveArticulatedToePose(spec, 1, 0, 0);
      const airborne = solveArticulatedToePose(spec, 1, 1, 0);

      // Perched toes curl firmly downward around circular wooden dowel (analytic chord wrap)
      assert.ok(perched.proxPitch >= 0.42, `expected perched curl >= 0.42, got ${perched.proxPitch}`);
      assert.ok(perched.midPitch >= 0.55, `expected perched mid curl >= 0.55, got ${perched.midPitch}`);

      // Flat floor toes splay flat horizontally with almost zero curl (NOT hooked like on a dowel!)
      assert.ok(flat.proxPitch < 0.1, `expected flat floor proxPitch < 0.1, got ${flat.proxPitch}`);
      assert.ok(flat.midPitch < 0.06, `expected flat floor midPitch < 0.06, got ${flat.midPitch}`);
      assert.ok(flat.clawPitch < 0.2, `expected flat floor clawPitch < 0.2, got ${flat.clawPitch}`);

      // Airborne toes relax half-curled underneath tucked legs
      assert.ok(airborne.proxPitch > flat.proxPitch + 0.25);
    }
  }
});

test('hardened leg IK maintains strict non-inverted vertical ordering under extreme pecking, flight, and floor steps', () => {
  const cases = [
    { pelvisY: -0.025, torsoPitch: 0.55, flatBlend: 0, stepLiftY: 0, air: 0 },
    { pelvisY: 0.015, torsoPitch: 0.48, flatBlend: 0, stepLiftY: 0, air: 1 },
    { pelvisY: -0.012, torsoPitch: 0.52, flatBlend: 1, stepLiftY: 0.012, air: 0 },
    { pelvisY: -0.008, torsoPitch: -0.25, flatBlend: 1, stepLiftY: 0.008, air: 0.5 },
  ];
  for (const c of cases) {
    const ik = solvePerchLegIK(1, 0.021, 0.05, 0.008, c.pelvisY, 0.004, c.air, {
      torsoPitch: c.torsoPitch,
      flatBlend: c.flatBlend,
      stepLiftY: c.stepLiftY,
      stepOffsetZ: 0.01,
    });
    assert.ok(ik.hipPos[1] > ik.anklePos[1] + 0.004, 'hip must stay strictly above ankle');
    assert.ok(ik.anklePos[1] > ik.footPos[1] + 0.004, 'ankle must stay strictly above foot');
    assert.ok(Number.isFinite(ik.thighPitch) && Number.isFinite(ik.anklePitch) && Number.isFinite(ik.thighRoll));
  }
});

test('direct 3D tactile petting classifies zones, accumulates bliss, leans into stroke, and awards care credits cleanly', () => {
  assert.equal(classifyBirdPetZone(0, 0.65), 'head');
  assert.equal(classifyBirdPetZone(0.6, 0.5), 'cheek');
  assert.equal(classifyBirdPetZone(0.1, 0.0), 'chest');
  assert.equal(classifyBirdPetZone(-0.7, 0.0), 'back');

  const pet = createDirectPettingState();
  let credits = 0;
  for (let i = 0; i < 8; i++) {
    const res = applyDirectPetStroke(pet, 0.5, 0.6, 0.09);
    if (res.awardedCareCredit) credits += 1;
    stepDirectPettingState(pet, 0.05, false, false);
  }

  assert.equal(pet.active, true);
  assert.ok(pet.bliss > 0.85, `expected high bliss after stroking, got ${pet.bliss}`);
  assert.equal(credits, 1, 'should award exactly one care credit within cooldown window');

  const anim = createAvianSkeletonAnimState(42);
  const pose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false);
  assert.ok(pose.pelvisY < -0.005, 'bird should crouch softly into user hand');
  assert.ok(pose.extraFluff > 0.7, 'plumage should fluff up warmly when petted');
  assert.ok(pose.extraBlink > 0.8, 'eyes should close blissfully when petted');
  assert.ok(pose.headYaw > 0.05, 'head should lean toward right-side cheek stroke');

  // Releasing stroke decays bliss smoothly back to 0
  endDirectPetStroke(pet);
  for (let i = 0; i < 40; i++) {
    stepDirectPettingState(pet, 0.1, false, false);
  }
  assert.equal(pet.bliss, 0);
});

test('lively avian skeleton animation runs head/eye saccades, nictitating blinks, gestures, singing beak, and cursor look-at', () => {
  const anim = createAvianSkeletonAnimState(1234);
  const pet = createDirectPettingState();

  const seenGestures = new Set<string>();
  let maxWingSpread = 0;
  let sawHeadMotion = false;
  let sawEyeSaccade = false;
  let sawNictitating = false;
  let prevHeadYaw = 0;

  for (let i = 0; i < 320; i++) {
    stepAvianSkeletonAnim(anim, 0.1, false, false, false);
    seenGestures.add(anim.gesture);
    const pose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false);
    maxWingSpread = Math.max(maxWingSpread, pose.leftWingSpread, pose.rightWingSpread);
    if (Math.abs(pose.headYaw - prevHeadYaw) > 0.08) sawHeadMotion = true;
    if (Math.abs(pose.eyeSaccadeYaw) > 0.03) sawEyeSaccade = true;
    if (pose.nictitatingBlink > 0.1) sawNictitating = true;
    prevHeadYaw = pose.headYaw;
  }

  assert.ok(anim.gestureCount >= 4, `expected lively gestures over 32s, got ${anim.gestureCount}`);
  assert.ok(seenGestures.size >= 3, `expected varied gestures, saw ${[...seenGestures].join(',')}`);
  assert.ok(sawHeadMotion, 'expected crisp avian head saccades');
  assert.ok(sawEyeSaccade, 'expected subtle independent eyeball micro-saccades');
  assert.ok(sawNictitating, 'expected periodic nictitating membrane blink');
  assert.ok(maxWingSpread > 0.12, 'expected visible wing stretch or ruffle movement');

  // Vocalization opens lower jaw beak & pulses tongue cleanly
  const singPose = evaluateAvianSkeletalPose(anim, pet, 0.9, 0, false, false);
  assert.ok(singPose.beakOpen > 0.08, `expected beak to open during song, got ${singPose.beakOpen}`);
  assert.ok(singPose.tongueBob > 0.2, `expected tongue motion during song, got ${singPose.tongueBob}`);

  // Cursor curiosity turns head smoothly toward pointer
  setAvianCursorLookTarget(anim, 0.9, 0.4, true);
  setAvianCursorLookTarget(anim, 0.9, 0.4, true);
  setAvianCursorLookTarget(anim, 0.9, 0.4, true);
  const lookPose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false);
  assert.ok(lookPose.neckYaw + lookPose.headYaw > 0.08);
});

test('surface-mode leg IK & toe grip adapt cleanly across perch, swing, bowl-rim, floor, and covered sleep lock', () => {
  const specs = getArticulatedToeSpecs(1, 'anisodactyl');
  const midToe = specs[1];

  const perchToe = solveArticulatedToePose(midToe, 0, 0, 0, 1.0);
  const swingToe = solveArticulatedToePose(midToe, 0, 0, 0, 1.24);
  const sleepToe = solveArticulatedToePose(midToe, 0, 0, 0, 1.38);
  const floorToe = solveArticulatedToePose(midToe, 1, 0, 0, 0);

  assert.ok(swingToe.proxPitch > perchToe.proxPitch, 'swing grip should wrap tighter than standard perch');
  assert.ok(sleepToe.proxPitch > swingToe.proxPitch, 'sleep lock should wrap tighter than waking swing');
  assert.ok(floorToe.proxPitch < 0.08 && floorToe.midPitch < 0.05, 'floor stance stays flat');

  const perchIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, { surfaceMode: 'perch' });
  const bowlIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, { surfaceMode: 'bowl-rim' });
  const sleepIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, { surfaceMode: 'perch', sleepLock: 1 });
  const swingTiltIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, {
    surfaceMode: 'swing',
    surfacePitch: 0.25,
  });

  assert.ok(Math.abs(bowlIk.footPos[0]) > Math.abs(perchIk.footPos[0]), 'bowl-rim uses wider stance');
  assert.ok(sleepIk.hipPos[1] < perchIk.hipPos[1], 'sleep lock crouches pelvis deeper onto perch');
  assert.ok(
    swingTiltIk.hipPos[1] > swingTiltIk.anklePos[1] && swingTiltIk.anklePos[1] > swingTiltIk.footPos[1],
    'swing counter-balance maintains strict vertical ordering',
  );
});

test('interactive expressions drive immediate beak cranial kinesis, throat pulse, smiling/alert eyes, blinks, and wing alula flare', () => {
  const kinds: BirdInteractionKind[] = [
    'greet-uncover',
    'feed-excited',
    'pet-touch',
    'drink-refresh',
    'zone-command',
    'species-hello',
  ];

  for (const kind of kinds) {
    const anim = createAvianSkeletonAnimState(777);
    const pet = createDirectPettingState();
    triggerAvianInteractionExpression(anim, kind, false);

    let maxBeak = 0;
    let maxUpperBeakTilt = 0;
    let maxThroat = 0;
    let maxHappySquint = 0;
    let maxAlert = 0;
    let maxBlink = 0;
    let maxWing = 0;
    let maxAlula = 0;

    for (let i = 0; i < 40; i++) {
      stepAvianSkeletonAnim(anim, 0.04, false, false, false);
      const pose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false);
      maxBeak = Math.max(maxBeak, pose.beakOpen);
      maxUpperBeakTilt = Math.max(maxUpperBeakTilt, pose.upperBeakMicroTilt);
      maxThroat = Math.max(maxThroat, pose.throatPulse);
      maxHappySquint = Math.max(maxHappySquint, pose.happyEyeSquint);
      maxAlert = Math.max(maxAlert, pose.eyeAlertOpen);
      maxBlink = Math.max(maxBlink, pose.extraBlink);
      maxWing = Math.max(maxWing, pose.leftWingSpread, pose.rightWingSpread);
      maxAlula = Math.max(maxAlula, pose.alulaFlare);
    }

    assert.ok(maxBeak > 0.04 || maxBlink > 0.1 || maxAlert > 0.1, `expected expressive reaction for ${kind}`);
    if (kind === 'greet-uncover' || kind === 'feed-excited' || kind === 'species-hello') {
      assert.ok(maxBeak > 0.12, `${kind} should open beak visibly`);
      assert.ok(maxUpperBeakTilt > 0.01, `${kind} should engage upper-beak cranial kinesis`);
      assert.ok(maxThroat > 0.15, `${kind} should pulse throat ruff`);
      assert.ok(maxWing > 0.08 && maxAlula > 0.1, `${kind} should shiver wings & flare alula`);
    }
    if (kind === 'pet-touch') {
      assert.ok(maxHappySquint > 0.25, 'pet-touch should engage warm smiling lower-lid squint');
    }
    if (kind === 'zone-command') {
      assert.ok(maxAlert > 0.2, 'zone-command should widen eyes alertly');
    }
  }
});

test('analytic toe contact kinematics seat foot pad & phalanges flush on lower perch, swing, bowl rim, and walnut tray floor', () => {
  for (const footType of ['anisodactyl', 'zygodactyl'] as const) {
    const specs = getArticulatedToeSpecs(1, footType);

    // 1) Main lower wooden perch (R = 0.01026): foot pad kisses y=0 and toes wrap tangent around dowel
    const perchIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, { surfaceMode: 'perch' });
    assert.ok(
      perchIk.footPos[1] >= 0.0018 && perchIk.footPos[1] <= 0.003,
      `perch foot pad Y (${perchIk.footPos[1]}) must seat pad sole flush on dowel crown y=0`,
    );
    for (const spec of specs) {
      const pose = solveArticulatedToePose(spec, 0, 0, 0, 1.0, BIRD_LOCAL_MAIN_PERCH_RADIUS);
      const fk = evaluateToeContactKinematics(perchIk.footPos[1], spec, pose, perchIk.footPos[2]);
      const midDist = Math.hypot(fk.midJointZPerp, fk.midJointY + BIRD_LOCAL_MAIN_PERCH_RADIUS);
      const clawDist = Math.hypot(fk.clawJointZPerp, fk.clawJointY + BIRD_LOCAL_MAIN_PERCH_RADIUS);
      assert.ok(
        midDist >= BIRD_LOCAL_MAIN_PERCH_RADIUS * 0.92 &&
          midDist <= BIRD_LOCAL_MAIN_PERCH_RADIUS + spec.radius * 2.2,
        `expected mid-joint tangent to perch R=${BIRD_LOCAL_MAIN_PERCH_RADIUS}, got dist=${midDist}`,
      );
      assert.ok(
        clawDist >= BIRD_LOCAL_MAIN_PERCH_RADIUS * 0.88 &&
          clawDist <= BIRD_LOCAL_MAIN_PERCH_RADIUS + spec.radius * 2.4,
        `expected claw-joint tangent to perch R=${BIRD_LOCAL_MAIN_PERCH_RADIUS}, got dist=${clawDist}`,
      );
    }

    // 2) Thinner hanging swing & brass bowl rim tighten wrap cleanly without inversion
    const centerSpec = specs[1];
    const perchPose = solveArticulatedToePose(centerSpec, 0, 0, 0, 1.0, BIRD_LOCAL_MAIN_PERCH_RADIUS);
    const swingPose = solveArticulatedToePose(centerSpec, 0, 0, 0, 1.24, BIRD_LOCAL_SWING_BAR_RADIUS);
    const bowlPose = solveArticulatedToePose(centerSpec, 0, 0, 0, 1.3, BIRD_LOCAL_BOWL_RIM_RADIUS);
    assert.ok(swingPose.proxPitch > perchPose.proxPitch, 'swing bar must curl toes tighter than main perch');
    assert.ok(bowlPose.proxPitch >= swingPose.proxPitch, 'thin bowl rim must wrap firmly');

    // 3) Flat oiled-walnut tray floor (flatBlend = 1): pad, knuckles & curved claw tips rest flush on y=0!
    const floorIk = solvePerchLegIK(1, 0.022, 0.056, 0, 0, 0, 0, { surfaceMode: 'floor', flatBlend: 1 });
    assert.ok(
      floorIk.footPos[1] >= 0.002 && floorIk.footPos[1] <= 0.0032,
      `floor foot pad Y (${floorIk.footPos[1]}) must seat sole flush on tray floor y=0`,
    );
    for (const spec of specs) {
      const flatPose = solveArticulatedToePose(spec, 1, 0, 0, 0, 0);
      const fk = evaluateToeContactKinematics(floorIk.footPos[1], spec, flatPose, floorIk.footPos[2]);
      assert.ok(
        fk.midJointY >= 0.0005 && fk.midJointY <= 0.0032,
        `flat floor mid-joint Y (${fk.midJointY}) must lie flush along tray floor`,
      );
      assert.ok(
        fk.clawJointY >= 0.0002 && fk.clawJointY <= 0.0032,
        `flat floor claw-joint Y (${fk.clawJointY}) must lie flush along tray floor`,
      );
      assert.ok(
        fk.clawTipY >= -0.0014 && fk.clawTipY <= 0.0014,
        `flat floor claw tip Y (${fk.clawTipY}) must touch walnut floor without floating or clipping`,
      );
    }
  }
});

test('species-specific singing beak mimicry produces distinct expressive vocal patterns for robin, budgie, and cockatiel', () => {
  let robinMaxBeak = 0;
  let robinMaxUpperTilt = 0;
  let robinMaxCheek = 0;
  let robinMaxSquint = 0;
  let budgieMaxGrind = 0;
  let cockatielMaxCrest = 0;

  for (let i = 0; i < 60; i++) {
    const t = i * 0.05;
    const robin = evaluateAvianVocalMimicry('robin', t, 0.92);
    const budgie = evaluateAvianVocalMimicry('budgie', t, 0.92);
    const cockatiel = evaluateAvianVocalMimicry('cockatiel', t, 0.92);

    robinMaxBeak = Math.max(robinMaxBeak, robin.beakOpen);
    robinMaxUpperTilt = Math.max(robinMaxUpperTilt, robin.upperBeakMicroTilt);
    robinMaxCheek = Math.max(robinMaxCheek, robin.cheekPuff);
    robinMaxSquint = Math.max(robinMaxSquint, robin.vocalEyeSquint);
    budgieMaxGrind = Math.max(budgieMaxGrind, Math.abs(budgie.jawGrind));
    cockatielMaxCrest = Math.max(cockatielMaxCrest, cockatiel.vocalCrestPulse);

    assert.ok(robin.throatPulse > 0.04 && budgie.throatPulse > 0.04 && cockatiel.throatPulse > 0.04);
    assert.ok(robin.upperBeakMicroTilt > 0 && budgie.upperBeakMicroTilt > 0 && cockatiel.upperBeakMicroTilt > 0);
    assert.ok(robin.cheekPuff > 0.1 && budgie.cheekPuff > 0.1 && cockatiel.cheekPuff > 0.1);
    assert.ok(robin.vocalTailPump < 0 && budgie.vocalTailPump < 0 && cockatiel.vocalTailPump < 0);
  }

  assert.ok(robinMaxBeak >= 0.4, `expected expressive robin open-throat song >= 0.4, got ${robinMaxBeak}`);
  assert.ok(robinMaxUpperTilt >= 0.085, `expected vivid cranial kinesis >= 0.085, got ${robinMaxUpperTilt}`);
  assert.ok(robinMaxCheek >= 0.65, `expected vocal cheek muff flare >= 0.65, got ${robinMaxCheek}`);
  assert.ok(robinMaxSquint >= 0.25, `expected melodic singing eye squint >= 0.25, got ${robinMaxSquint}`);
  assert.ok(budgieMaxGrind > 0.02, `expected playful budgie mandible chatter grind, got ${budgieMaxGrind}`);
  assert.ok(cockatielMaxCrest > 0.2, `expected cockatiel rhythmic singing crest pulse, got ${cockatielMaxCrest}`);

  const quiet = evaluateAvianVocalMimicry('robin', 1.2, 0.0);
  assert.equal(quiet.beakOpen, 0);
  assert.equal(quiet.throatPulse, 0);
  assert.equal(quiet.cheekPuff, 0);
  assert.equal(quiet.vocalEyeSquint, 0);
});

test('biological gaze-shift blink reflex triggers natural asymmetric eyelid blink during crisp head turns', () => {
  const anim = createAvianSkeletonAnimState(20260917);
  const pet = createDirectPettingState();
  let sawSaccadeBlink = false;

  for (let step = 0; step < 300; step++) {
    stepAvianSkeletonAnim(anim, 0.04, false, false, false);
    if (anim.saccadeBlinkElapsed >= 0) {
      const pose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false, 'robin');
      if (pose.extraBlink > 0.35) {
        sawSaccadeBlink = true;
        break;
      }
    }
  }
  assert.ok(sawSaccadeBlink, 'expected natural gaze-shift blink reflex during head saccades');
});

test('bilateral feet, legs, and toes maintain strictly positive clearance with zero interpenetration across all species and stances', () => {
  const speciesSpacings = [
    { name: 'robin', footType: 'anisodactyl' as const, spacing: 0.0265, hipY: 0.064 },
    { name: 'budgie', footType: 'zygodactyl' as const, spacing: 0.0245, hipY: 0.05 },
    { name: 'cockatiel', footType: 'zygodactyl' as const, spacing: 0.026, hipY: 0.058 },
  ];

  const stances = [
    { label: 'perch-neutral', pelvisX: 0, pelvisY: 0, flat: 0, air: 0, mode: 'perch' as const, grip: 1.0, radius: BIRD_LOCAL_MAIN_PERCH_RADIUS },
    { label: 'perch-sway-left', pelvisX: -0.015, pelvisY: -0.01, flat: 0, air: 0, mode: 'perch' as const, grip: 1.0, radius: BIRD_LOCAL_MAIN_PERCH_RADIUS },
    { label: 'perch-sway-right', pelvisX: 0.015, pelvisY: -0.01, flat: 0, air: 0, mode: 'perch' as const, grip: 1.0, radius: BIRD_LOCAL_MAIN_PERCH_RADIUS },
    { label: 'swing-tight', pelvisX: 0.008, pelvisY: -0.006, flat: 0, air: 0, mode: 'swing' as const, grip: 1.24, radius: BIRD_LOCAL_SWING_BAR_RADIUS },
    { label: 'bowl-rim', pelvisX: -0.006, pelvisY: -0.008, flat: 0, air: 0, mode: 'bowl-rim' as const, grip: 1.3, radius: BIRD_LOCAL_BOWL_RIM_RADIUS },
    { label: 'floor-flat', pelvisX: 0.005, pelvisY: -0.004, flat: 1, air: 0, mode: 'floor' as const, grip: 0, radius: 0 },
    { label: 'airborne-tuck', pelvisX: 0, pelvisY: 0.01, flat: 0, air: 1, mode: 'perch' as const, grip: 0.6, radius: BIRD_LOCAL_MAIN_PERCH_RADIUS },
  ];

  for (const sp of speciesSpacings) {
    for (const st of stances) {
      const report = evaluateBilateralFootClearance(
        sp.footType,
        sp.spacing,
        sp.hipY,
        st.pelvisX,
        st.pelvisY,
        0,
        st.air,
        {
          flatBlend: st.flat,
          surfaceGripTightness: st.grip,
          surfaceRadiusLocal: st.radius,
        },
      );
      assert.equal(
        report.hasInterpenetration,
        false,
        `${sp.name} (${st.label}) had foot/leg interpenetration: bilateralToe=${report.minBilateralToeClearance.toFixed(5)}, joint=${report.minBilateralJointClearance.toFixed(5)}, sameFoot=${report.minSameFootToeClearance.toFixed(5)}`,
      );
      assert.ok(report.minBilateralToeClearance > 0.002, `${sp.name} (${st.label}) bilateral toe clearance too tight: ${report.minBilateralToeClearance}`);
      assert.ok(report.minBilateralJointClearance > 0.015, `${sp.name} (${st.label}) bilateral joint clearance too tight: ${report.minBilateralJointClearance}`);
    }
  }
});

test('wing feather layer layout strictly stratifies alula, coverts, secondaries, and primaries with positive shingle clearance', () => {
  for (const side of [-1, 1] as const) {
    const layout = computeWingFeatherLayerLayout(side, 0.09, 0.1, 0.068);
    assert.equal(layout.coverts.length, 5);
    assert.equal(layout.secondaries.length, 6);
    assert.equal(layout.primaries.length, 7);
    assert.ok(
      layout.minTierVerticalGap >= 0.0024,
      `expected strict vertical tier separation >= 0.0024, got ${layout.minTierVerticalGap}`,
    );
    assert.ok(layout.minBladeStepGap >= 0.0005, `expected positive shingle step gap, got ${layout.minBladeStepGap}`);
    assert.ok(layout.alula.posY > layout.coverts[0].posY, 'alula must sit cleanly above coverts');
    assert.ok(
      layout.coverts[layout.coverts.length - 1].posY > layout.secondaries[0].posY,
      'coverts must sit cleanly above secondaries',
    );
    assert.ok(
      layout.secondaries[layout.secondaries.length - 1].posY > layout.primaries[0].posY,
      'secondaries must sit cleanly above primaries',
    );
  }
});

test('folded volumetric wings maintain positive flank clearance without torso clipping across all species and fluff states', () => {
  // Matches sculpted torso flank-pocket widths & calibrated shoulder mounts in windowBirdPlumage.ts
  const speciesProfiles = [
    {
      name: 'robin',
      shoulderX: 0.0532,
      torsoMidFlankX: 0.0518,
      torsoLowerFlankX: 0.0472,
      torsoRumpFlankX: 0.0365,
      furLength: 0.0032,
    },
    {
      name: 'budgie',
      shoulderX: 0.0468,
      torsoMidFlankX: 0.0452,
      torsoLowerFlankX: 0.0412,
      torsoRumpFlankX: 0.0315,
      furLength: 0.0028,
    },
    {
      name: 'cockatiel',
      shoulderX: 0.0502,
      torsoMidFlankX: 0.0484,
      torsoLowerFlankX: 0.0442,
      torsoRumpFlankX: 0.0342,
      furLength: 0.003,
    },
  ];

  for (const sp of speciesProfiles) {
    for (const fluffAmount of [0, 0.5, 1]) {
      const report = evaluateWingFlankClearance({
        shoulderX: sp.shoulderX,
        torsoMidFlankX: sp.torsoMidFlankX,
        torsoLowerFlankX: sp.torsoLowerFlankX,
        torsoRumpFlankX: sp.torsoRumpFlankX,
        furLength: sp.furLength,
        fluffAmount,
      });
      assert.equal(
        report.hasTorsoClipping,
        false,
        `${sp.name} (fluff=${fluffAmount}) clipped torso flank: covert=${report.covertFlankClearance.toFixed(5)}, sec=${report.secondaryFlankClearance.toFixed(5)}, pri=${report.primaryFlankClearance.toFixed(5)}`,
      );
      assert.ok(report.covertFlankClearance > 0.001, `${sp.name} covert flank clearance too small`);
      assert.ok(report.secondaryFlankClearance > 0.0005, `${sp.name} secondary flank clearance too small`);
      assert.ok(report.primaryFlankClearance > 0.004, `${sp.name} primary flank clearance too small`);
    }
  }
});

test('expanded lifelike gestures drive wing shrug lift, feather ripple cascade, dynamic tail spread, and honor reducedMotion', () => {
  const anim = createAvianSkeletonAnimState(20261212);
  const pet = createDirectPettingState();
  const seen = new Set<string>();
  let maxWingShrug = 0;
  let maxWingRipple = 0;
  let maxTailSpread = 0;

  for (let i = 0; i < 1200; i++) {
    stepAvianSkeletonAnim(anim, 0.1, false, false, false);
    seen.add(anim.gesture);
    const pose = evaluateAvianSkeletalPose(anim, pet, 0, 0, false, false, 'robin');
    assert.ok(Number.isFinite(pose.wingShrugY) && Number.isFinite(pose.wingRipple) && Number.isFinite(pose.tailSpreadExtra));
    maxWingShrug = Math.max(maxWingShrug, Math.abs(pose.wingShrugY));
    maxWingRipple = Math.max(maxWingRipple, Math.abs(pose.wingRipple));
    maxTailSpread = Math.max(maxTailSpread, Math.abs(pose.tailSpreadExtra));
  }

  const newGestures = ['wing-shrug-settle', 'beak-wipe', 'double-take-listen', 'sing-trill-idle'];
  const matchedNew = newGestures.filter((g) => seen.has(g));
  assert.ok(
    matchedNew.length >= 3,
    `expected at least 3 of the new lively gestures over 120s, saw ${matchedNew.join(', ')} (all: ${[...seen].join(', ')})`,
  );
  assert.ok(maxWingShrug > 0.0025, `expected visible wingShrugY lift, got ${maxWingShrug}`);
  assert.ok(maxWingRipple > 0.08, `expected visible wingRipple cascade, got ${maxWingRipple}`);
  assert.ok(maxTailSpread > 0.12, `expected visible tailSpreadExtra fan, got ${maxTailSpread}`);

  // Reduced motion cleanly freezes extra wing/tail dynamics to zero
  const reducedPose = evaluateAvianSkeletalPose(anim, pet, 0, 0, true, false, 'robin');
  assert.equal(reducedPose.wingShrugY, 0);
  assert.equal(reducedPose.wingRipple, 0);
  assert.equal(reducedPose.tailSpreadExtra, 0);
});





