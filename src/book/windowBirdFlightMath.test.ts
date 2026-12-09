import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BIRD_LOCAL_MAIN_PERCH_RADIUS,
  BIRD_LOCAL_SWING_BAR_RADIUS,
  CAGE_FLIGHT_MAX_Y,
  CAGE_FLIGHT_MIN_Y,
  CAGE_FLIGHT_SAFE_RADIUS,
  CAGE_PERCH_SPOTS,
  CAGE_SWING_MAX_ANGLE,
  CAGE_SWING_PIVOT_Z,
  CAGE_SWING_ROPE_LEN,
  commandBirdFlightTo,
  createCageFlightState,
  evaluateCageFlightPose,
  nudgeCageSwing,
  stepCageFlightState,
  triggerScenicCageFlight,
} from './windowBirdFlightMath';

test('3D cage flight progresses through takeoff, airborne wingbeats, landing flare, and settles cleanly inside cage dome', () => {
  const state = createCageFlightState(42);
  assert.equal(state.phase, 'perched');
  assert.equal(state.currentSpot, 'main-perch-center');

  const started = commandBirdFlightTo(state, 'swing-perch', false, false);
  assert.equal(started, true);
  assert.equal(state.phase, 'takeoff-crouch');

  let sawAirborne = false;
  let sawLanding = false;
  let maxWingUnfold = 0;
  let minFlap = Infinity;
  let maxFlap = -Infinity;

  for (let i = 0; i < 120; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
    const pose = evaluateCageFlightPose(state, false, false);

    // Every frame stays strictly inside safe cage dome bounds!
    const r = Math.hypot(pose.anchorX, pose.anchorZ);
    assert.ok(r <= CAGE_FLIGHT_SAFE_RADIUS + 0.01, `flight radius ${r} exceeded safe cage cylinder`);
    assert.ok(
      pose.anchorY >= CAGE_FLIGHT_MIN_Y - 0.03 && pose.anchorY <= CAGE_FLIGHT_MAX_Y + 0.05,
      `flight Y ${pose.anchorY} left cage vertical bounds`,
    );

    if (pose.phase === 'airborne-flight') {
      sawAirborne = true;
      maxWingUnfold = Math.max(maxWingUnfold, pose.wingUnfold);
      minFlap = Math.min(minFlap, pose.wingFlapAngle);
      maxFlap = Math.max(maxFlap, pose.wingFlapAngle);
      assert.equal(pose.airborneBlend, 1);
    } else if (pose.phase === 'landing-flare') {
      sawLanding = true;
    }
  }

  assert.equal(sawAirborne, true, 'expected bird to enter airborne flight');
  assert.equal(sawLanding, true, 'expected bird to enter landing flare');
  assert.ok(maxWingUnfold >= 0.98, 'wings should fully unfold during airborne flight');
  assert.ok(maxFlap - minFlap > 1.2, 'wings should flap dynamically through full stroke range');
  assert.equal(state.phase, 'perched');
  assert.equal(state.currentSpot, 'swing-perch');
  assert.equal(state.flightCount, 1);
  // Landing on the hanging swing imparts realistic pendulum sway!
  assert.ok(Math.abs(state.swingAngle) > 0.01 || Math.abs(state.swingVel) > 0.05);
});

test('floor dish flights perform realistic pecking at floor feeder and dip-and-swallow drinking at floor water saucer without dish overlap', () => {
  const state = createCageFlightState(99);
  // Redundant raised wall-mounted side bowls have been removed from cage routes
  assert.equal('seed-bowl' in CAGE_PERCH_SPOTS, false);
  assert.equal('water-bowl' in CAGE_PERCH_SPOTS, false);

  // Floor spots maintain generous clearance from both floor dishes (-0.16, 0.21) and (0.15, 0.22)
  for (const id of ['tray-floor-left', 'tray-floor-center', 'tray-floor-right'] as const) {
    const sp = CAGE_PERCH_SPOTS[id];
    const distToFeeder = Math.hypot(sp.x - -0.16, sp.z - 0.21);
    const distToWater = Math.hypot(sp.x - 0.15, sp.z - 0.22);
    assert.ok(distToFeeder >= 0.22, `${id} too close to floor feeder (${distToFeeder})`);
    assert.ok(distToWater >= 0.22, `${id} too close to floor water dish (${distToWater})`);
  }

  commandBirdFlightTo(state, 'tray-floor-left', false, false);
  for (let i = 0; i < 100; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
  }
  assert.equal(state.currentSpot, 'tray-floor-left');

  let maxEatPitch = 0;
  let maxEatBeak = 0;
  for (let i = 0; i < 60; i++) {
    stepCageFlightState(state, 0.04, false, false, false);
    const pose = evaluateCageFlightPose(state, false, false);
    maxEatPitch = Math.max(maxEatPitch, pose.bowlHeadPitch);
    maxEatBeak = Math.max(maxEatBeak, pose.bowlBeakOpen);
  }
  assert.ok(maxEatPitch > 0.25, 'expected pecking head motion at floor feeder');
  assert.ok(maxEatBeak > 0.08, 'expected beak opening while eating seeds');

  // Now walk to floor water saucer and verify downward dip + upward swallow tilt
  commandBirdFlightTo(state, 'tray-floor-right', false, false);
  for (let i = 0; i < 100; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
  }
  assert.equal(state.currentSpot, 'tray-floor-right');
  let minDrinkHead = Infinity;
  let maxDrinkHead = -Infinity;
  for (let i = 0; i < 80; i++) {
    stepCageFlightState(state, 0.04, false, false, false);
    const pose = evaluateCageFlightPose(state, false, false);
    minDrinkHead = Math.min(minDrinkHead, pose.bowlHeadPitch);
    maxDrinkHead = Math.max(maxDrinkHead, pose.bowlHeadPitch);
  }
  assert.ok(maxDrinkHead > 0.2, 'expected downward dip toward floor water dish');
  assert.ok(minDrinkHead < -0.2, 'expected upward swallow tilt after drinking');
});

test('petting suppresses autonomous takeoff, covered returns to center perch, and reducedMotion teleports cleanly', () => {
  const state = createCageFlightState(7);
  // Autonomous timer would normally trigger within ~6s, but petting holds the bird steady
  for (let i = 0; i < 120; i++) {
    stepCageFlightState(state, 0.1, false, false, true);
  }
  assert.equal(state.phase, 'perched');
  assert.equal(state.flightCount, 0);

  // Trigger scenic flight in reducedMotion snaps cleanly without airborne flapping
  const dest = triggerScenicCageFlight(state, false, true);
  assert.ok(dest !== null && dest !== 'main-perch-center');
  assert.equal(state.phase, 'perched');
  assert.equal(state.currentSpot, dest);

  // Covering the cage returns bird safely to main center perch
  stepCageFlightState(state, 0.05, false, true, false);
  const sleepPose = evaluateCageFlightPose(state, false, true);
  assert.equal(sleepPose.spotId, 'main-perch-center');
  assert.equal(sleepPose.anchorX, CAGE_PERCH_SPOTS['main-perch-center'].x);
  assert.equal(sleepPose.isAirborne, false);
});

test('cage floor spots trigger flatFootBlend=1, alternating floor walking steps, and figure-8 flight wing sweep', () => {
  const state = createCageFlightState(314);
  commandBirdFlightTo(state, 'tray-floor-left', false, false);

  let maxSweep = -Infinity;
  let minSweep = Infinity;
  let maxPronation = -Infinity;
  let minPronation = Infinity;

  for (let i = 0; i < 120; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
    const pose = evaluateCageFlightPose(state, false, false);
    if (pose.phase === 'airborne-flight') {
      maxSweep = Math.max(maxSweep, pose.wingSweep);
      minSweep = Math.min(minSweep, pose.wingSweep);
      maxPronation = Math.max(maxPronation, pose.wingPronation);
      minPronation = Math.min(minPronation, pose.wingPronation);
    }
  }

  assert.equal(state.phase, 'perched');
  assert.equal(state.currentSpot, 'tray-floor-left');
  assert.ok(maxSweep - minSweep > 0.3, 'expected forward/back figure-8 wing sweep in flight');
  assert.ok(maxPronation - minPronation > 0.4, 'expected pronation/supination twist in flight');

  const floorStanding = evaluateCageFlightPose(state, false, false);
  assert.equal(floorStanding.flatFootBlend, 1, 'standing on cage tray floor must engage flat feet');

  // Walking from one floor spot to another uses floor-walk with alternating left/right leg lifts!
  commandBirdFlightTo(state, 'tray-floor-right', false, false);
  assert.equal(state.phase, 'floor-walk');

  let maxLeftLift = 0;
  let maxRightLift = 0;
  for (let i = 0; i < 60; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
    const pose = evaluateCageFlightPose(state, false, false);
    maxLeftLift = Math.max(maxLeftLift, pose.leftStepLiftY);
    maxRightLift = Math.max(maxRightLift, pose.rightStepLiftY);
    if (pose.phase === 'floor-walk') {
      assert.equal(pose.flatFootBlend, 1);
      assert.equal(pose.isAirborne, false);
    }
  }
  assert.ok(maxLeftLift > 0.005 && maxRightLift > 0.005, 'expected alternating left/right walking steps');
  assert.equal(state.phase, 'perched');
  assert.equal(state.currentSpot, 'tray-floor-right');
});

test('cage flight pose exposes accurate surfaceMode, grip tightness, swing balance, sleep lock, and floor contact shadow', () => {
  const state = createCageFlightState(515);

  // Default main perch
  const mainPerch = evaluateCageFlightPose(state, false, false);
  assert.equal(mainPerch.surfaceMode, 'perch');
  assert.equal(mainPerch.surfaceGripTightness, 1.0);
  assert.equal(mainPerch.surfaceRadiusLocal, BIRD_LOCAL_MAIN_PERCH_RADIUS);
  assert.equal(mainPerch.floorContactShadow, 0);

  // Covered sleep mode enforces deep flexor-tendon roost lock on center perch
  const coveredSleep = evaluateCageFlightPose(state, false, true);
  assert.equal(coveredSleep.surfaceMode, 'perch');
  assert.equal(coveredSleep.surfaceRadiusLocal, BIRD_LOCAL_MAIN_PERCH_RADIUS);
  assert.ok(coveredSleep.surfaceGripTightness >= 1.35, 'sleep lock should tighten toe grip');
  assert.equal(coveredSleep.floorContactShadow, 0);

  // Hanging swing gives tighter dowel grip + live counter-balance pitch, and stays safely clear of dome bars on strong push
  commandBirdFlightTo(state, 'swing-perch', false, false);
  for (let i = 0; i < 120; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
  }
  nudgeCageSwing(state, 2.2, false);
  let maxAbsSwingAngle = 0;
  for (let i = 0; i < 80; i++) {
    stepCageFlightState(state, 0.025, false, false, false);
    const p = evaluateCageFlightPose(state, false, false);
    maxAbsSwingAngle = Math.max(maxAbsSwingAngle, Math.abs(p.swingAngle));
    // Even with a long cockatiel tail extending 0.28m behind anchor, never clip back cage wall (barRadius=0.59)
    const backmostTailZ = CAGE_SWING_PIVOT_Z - Math.sin(CAGE_SWING_MAX_ANGLE) * CAGE_SWING_ROPE_LEN - 0.28;
    assert.ok(backmostTailZ > -0.56, `swing backmost tail Z (${backmostTailZ}) clipped cage wall`);
  }
  assert.ok(maxAbsSwingAngle <= CAGE_SWING_MAX_ANGLE + 1e-6);

  const swingPose = evaluateCageFlightPose(state, false, false);
  assert.equal(swingPose.surfaceMode, 'swing');
  assert.equal(swingPose.surfaceRadiusLocal, BIRD_LOCAL_SWING_BAR_RADIUS);
  assert.ok(swingPose.surfaceGripTightness > 1.2);
  assert.ok(Math.abs(swingPose.swingBalancePitch) > 0.005 || swingPose.swingBalanceWingFlutter > 0.005);

  // Walnut tray floor engages flat floor mode, zero cylinder radius, zero wrap grip, and full contact shadow
  commandBirdFlightTo(state, 'tray-floor-center', false, true);
  const floorPose = evaluateCageFlightPose(state, false, false);
  assert.equal(floorPose.surfaceMode, 'floor');
  assert.equal(floorPose.surfaceRadiusLocal, 0);
  assert.equal(floorPose.surfaceGripTightness, 0);
  assert.equal(floorPose.floorContactShadow, 1);
});


