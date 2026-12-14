import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COURTYARD_CAR_PAINTS,
  COURTYARD_CAR_STYLES,
  COURTYARD_ROAD_TOTAL_LENGTH,
  createCourtyardTrafficState,
  evaluateCarWorldPose,
  projectRoadPointToRightWindowGlass,
  resolveTrafficLightingProfile,
  sampleCourtyardRoad,
  stepCourtyardTrafficState,
  verifyRoadSpatialClearances,
  type CourtyardRoadZone,
} from './courtyardTrafficMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('continuous road connects back courtyard around exterior corner into right window street', () => {
  const report = verifyRoadSpatialClearances();
  assert.equal(report.clearsBackGlass, true, 'road must stay outside back window glass');
  assert.equal(report.clearsRightGlass, true, 'road must stay outside right window glass');
  assert.equal(report.reachesBackWindow, true, 'road must be visible through back window');
  assert.equal(report.reachesRightWindow, true, 'road must continue into right window');
  assert.ok(
    report.minStreetlampDist > 1.4,
    `road centerline must stay clear of streetlamp pole (got ${report.minStreetlampDist.toFixed(2)})`,
  );
  assert.ok(COURTYARD_ROAD_TOTAL_LENGTH > 24, 'road should span a realistic courtyard + corner + street run');
});

test('road stays strictly in front of both exterior backdrop planes so cars are never occluded', () => {
  for (let i = 0; i <= 120; i++) {
    const s = sampleCourtyardRoad(i / 120);
    if (s.zone === 'back-window') {
      assert.ok(
        s.z > WINDOW_ROOM_BOUNDS.exteriorDiorama.buildingZ + 1.2,
        `back window road Z=${s.z.toFixed(2)} must stay well in front of back building vista`,
      );
    }
    if (s.zone === 'right-window') {
      assert.ok(
        s.x < RIGHT_WINDOW_BOUNDS.vistaDistanceX - 0.5,
        `right window road X=${s.x.toFixed(2)} must stay in front of right window vista`,
      );
      assert.ok(
        s.x > RIGHT_WINDOW_BOUNDS.glassX + 2.5,
        `right window road X=${s.x.toFixed(2)} must stay outside right window glass`,
      );
    }
  }
});

test('single forward car preserves identity as it passes back window, turns corner, and recedes in right window', () => {
  const state = createCourtyardTrafficState(42);
  assert.equal(state.cars.length, 1);
  const leadId = state.cars[0].id;
  const leadStyle = state.cars[0].styleId;
  const leadPaint = state.cars[0].paintIndex;

  const seenZones: CourtyardRoadZone[] = [];
  let minScaleInRightWindow = Infinity;
  let maxScaleInBackWindow = 0;

  for (let step = 0; step < 650; step++) {
    stepCourtyardTrafficState(state, 0.05);
    const car = state.cars.find((c) => c.id === leadId);
    if (!car) break;
    assert.equal(car.styleId, leadStyle, 'car model must never mutate mid-journey');
    assert.equal(car.paintIndex, leadPaint, 'car paint must never mutate mid-journey');

    const pose = evaluateCarWorldPose(car.progress, car.direction, car.laneOffset);
    if (seenZones[seenZones.length - 1] !== car.zone) {
      seenZones.push(car.zone);
    }
    if (car.zone === 'back-window') {
      maxScaleInBackWindow = Math.max(maxScaleInBackWindow, pose.scale);
    }
    if (car.zone === 'right-window' || car.zone === 'receding-far') {
      minScaleInRightWindow = Math.min(minScaleInRightWindow, pose.scale);
    }
  }

  assert.ok(seenZones.includes('back-window'), `expected back-window in ${seenZones.join(' -> ')}`);
  assert.ok(seenZones.includes('corner-turn'), `expected corner-turn in ${seenZones.join(' -> ')}`);
  assert.ok(seenZones.includes('right-window'), `expected right-window in ${seenZones.join(' -> ')}`);
  assert.ok(seenZones.includes('receding-far'), `expected receding-far in ${seenZones.join(' -> ')}`);
  assert.ok(
    seenZones.indexOf('back-window') < seenZones.indexOf('corner-turn') &&
      seenZones.indexOf('corner-turn') < seenZones.indexOf('right-window'),
    `expected monotonic window progression, got ${seenZones.join(' -> ')}`,
  );
  assert.ok(
    minScaleInRightWindow < maxScaleInBackWindow * 0.65,
    'car must smoothly taper in perspective scale as it drives away down the right-window road',
  );
  assert.ok(state.totalCrossWindowCompletions >= 1, 'car should complete its journey cleanly');
});

test('periodic traffic spawns varied models and colors rarely with peaceful empty pauses and lane separation', () => {
  const state = createCourtyardTrafficState(1337);
  const seenStyles = new Set<string>();
  const seenPaints = new Set<number>();
  const seenDirections = new Set<number>();
  let emptySteps = 0;
  let maxConcurrent = 0;

  // Simulate 10 minutes of quiet winter evening (12000 * 0.05s = 600s)
  for (let step = 0; step < 12000; step++) {
    stepCourtyardTrafficState(state, 0.05);
    if (state.cars.length === 0) emptySteps += 1;
    if (state.cars.length > maxConcurrent) maxConcurrent = state.cars.length;
    for (const car of state.cars) {
      seenStyles.add(car.styleId);
      seenPaints.add(car.paintIndex);
      seenDirections.add(car.direction);
      assert.equal(Math.sign(car.laneOffset), car.direction, 'lane offset must separate opposing directions');
    }
    // Check same-lane separation
    for (let i = 0; i < state.cars.length; i++) {
      for (let j = i + 1; j < state.cars.length; j++) {
        const a = state.cars[i];
        const b = state.cars[j];
        if (a.direction === b.direction) {
          assert.ok(
            Math.abs(a.progress - b.progress) > 0.05,
            `same-lane cars must never collide (gap=${Math.abs(a.progress - b.progress).toFixed(3)})`,
          );
        }
      }
    }
  }

  assert.ok(seenStyles.size >= 3, `expected varied car models, got ${seenStyles.size} of ${COURTYARD_CAR_STYLES.length}`);
  assert.ok(seenPaints.size >= 4, `expected varied car paints, got ${seenPaints.size} of ${COURTYARD_CAR_PAINTS.length}`);
  assert.equal(seenDirections.size, 2, 'traffic should include both primary courtyard->street and return flows');
  assert.ok(maxConcurrent <= 2, `rare courtyard traffic should never crowd road (maxConcurrent=${maxConcurrent})`);
  assert.ok(
    emptySteps > 1200,
    `winter courtyard should have generous calm empty stretches without cars (emptySec=${(emptySteps * 0.05).toFixed(1)}s)`,
  );
  assert.ok(
    state.totalSpawned <= 24,
    `over 10 minutes cars should remain occasional rather than constant (spawned=${state.totalSpawned})`,
  );
});

test('traffic lighting profile adapts cleanly across daylight, lamp, twilight, and blood moon', () => {
  const day = resolveTrafficLightingProfile('daylight', false);
  const lamp = resolveTrafficLightingProfile('lamp', false);
  const twilight = resolveTrafficLightingProfile('twilight', false);
  const blood = resolveTrafficLightingProfile('twilight', true);

  assert.ok(day.headlightBeamOpacity < 0.08, 'daylight should hide night headlight beams');
  assert.ok(lamp.headlightBeamOpacity > 0.25, 'lamp evening should display warm headlight beams');
  assert.ok(twilight.headlightBeamOpacity > lamp.headlightBeamOpacity, 'twilight beams should be brightest');
  assert.ok(twilight.taillightHaloOpacity > day.taillightHaloOpacity * 3, 'evening taillights should glow vividly');
  assert.notEqual(blood.roadSnowShoulderHex, twilight.roadSnowShoulderHex, 'blood moon should tint snow shoulders');
});

test('velocity and orientation stay silky-smooth across window boundaries with perspective-coordinated speed', () => {
  const state = createCourtyardTrafficState(77);
  // Isolate the lead car so following-distance damping doesn't confound pure road speed curve
  state.cars = [state.cars[0]];
  const car = state.cars[0];
  const trackedId = car.id;
  car.progress = 0.08;
  const style = COURTYARD_CAR_STYLES.find((s) => s.id === car.styleId) ?? COURTYARD_CAR_STYLES[0];

  let prevSpeed = car.currentSpeedWorld;
  let maxSpeedJumpPerStep = 0;
  let maxSteerAbs = 0;
  let backApparentSum = 0;
  let backApparentCount = 0;
  let rightApparentSum = 0;
  let rightApparentCount = 0;
  let prevScaleInRight = Infinity;

  for (let step = 0; step < 900; step++) {
    stepCourtyardTrafficState(state, 0.05);
    const active = state.cars.find((c) => c.id === trackedId);
    if (!active) break;

    const jump = Math.abs(active.currentSpeedWorld - prevSpeed);
    if (jump > maxSpeedJumpPerStep) maxSpeedJumpPerStep = jump;
    prevSpeed = active.currentSpeedWorld;

    maxSteerAbs = Math.max(maxSteerAbs, Math.abs(active.steerAngleRad));

    const pose = evaluateCarWorldPose(active.progress, active.direction, active.laneOffset, style.wheelBase);
    // Apparent physical speed in car-lengths per second
    const apparentCarLengthsPerSec = active.currentSpeedWorld / (style.length * pose.scale);
    if (active.zone === 'back-window') {
      backApparentSum += apparentCarLengthsPerSec;
      backApparentCount += 1;
    } else if (active.zone === 'right-window') {
      rightApparentSum += apparentCarLengthsPerSec;
      rightApparentCount += 1;
      assert.ok(
        pose.scale <= prevScaleInRight + 0.004,
        `right-window perspective scale should taper monotonically (prev=${prevScaleInRight.toFixed(3)}, now=${pose.scale.toFixed(3)})`,
      );
      prevScaleInRight = pose.scale;
    }
  }

  assert.ok(
    maxSpeedJumpPerStep < 0.08,
    `speed transitions across zones must be C1 smooth without sudden jumps (maxJump=${maxSpeedJumpPerStep.toFixed(4)})`,
  );
  assert.ok(maxSteerAbs > 0.08 && maxSteerAbs < 0.45, `front wheels should steer naturally into corner (maxSteer=${maxSteerAbs.toFixed(3)})`);
  assert.ok(backApparentCount > 20 && rightApparentCount > 20, 'car should spend meaningful visible time in both windows');

  const avgBackApparent = backApparentSum / backApparentCount;
  const avgRightApparent = rightApparentSum / rightApparentCount;
  const speedRatio = avgRightApparent / avgBackApparent;
  assert.ok(
    speedRatio > 0.80 && speedRatio < 1.35,
    `apparent speed in car-lengths/sec should stay coordinated across windows (back=${avgBackApparent.toFixed(2)}, right=${avgRightApparent.toFixed(2)}, ratio=${speedRatio.toFixed(2)})`,
  );
});

test('cars smoothly fade into winter atmospheric haze at far vanishing point without popping', () => {
  const midPose = evaluateCarWorldPose(0.45, 1, 0.33, 0.74);
  const recedingPose = evaluateCarWorldPose(0.86, 1, 0.33, 0.74);
  const vanishingPose = evaluateCarWorldPose(0.96, 1, 0.33, 0.74);
  const entryPose = evaluateCarWorldPose(0.015, 1, 0.33, 0.74);

  assert.equal(midPose.opacity, 1, 'mid-journey car must be fully opaque');
  assert.equal(midPose.atmosphericHaze, 0, 'near courtyard car should have zero distance haze');
  assert.ok(recedingPose.atmosphericHaze > 0.45, 'receding right-window car should pick up winter depth haze');
  assert.ok(vanishingPose.opacity > 0.05 && vanishingPose.opacity < 0.45, 'car should smoothly dissolve near vanishing point');
  assert.ok(entryPose.opacity > 0.02 && entryPose.opacity < 0.40, 'car should smoothly fade in behind left entrance');
});

test('Window 2 road path stays grounded on the real snowy lane and tucks its far exit behind the right wooden mullion', () => {
  const startSample = sampleCourtyardRoad(0.0);
  const endSample = sampleCourtyardRoad(1.0);
  const endProj = projectRoadPointToRightWindowGlass(endSample.x, endSample.y, endSample.z);

  // Left spawn/despawn point must lie far behind Window 1's left wall even from extreme right orbits
  assert.ok(
    startSample.x <= -11.5,
    `left spawn/despawn X (${startSample.x.toFixed(2)}) must stay strictly hidden behind left building wall`,
  );

  // Far right exit/spawn point must tuck cleanly behind the right vertical wooden mullion (Z = +2.50) at horizon height
  assert.ok(
    endProj.winZ >= 2.44 && endProj.winZ <= 2.60,
    `far exit winZ (${endProj.winZ.toFixed(2)}) should tuck behind right wooden mullion [2.44..2.60]`,
  );
  assert.ok(
    endProj.winY >= 1.00 && endProj.winY <= 1.14,
    `far exit winY (${endProj.winY.toFixed(2)}) should sit right on the distant road horizon [1.00..1.14]`,
  );

  // Across Window 2, the projected road must climb monotonically along the snowy road without floating into the trees
  let prevWinY = -Infinity;
  let checkedCenterPoints = 0;
  for (let i = 0; i <= 100; i++) {
    const s = sampleCourtyardRoad(i / 100);
    if (s.zone !== 'right-window' && s.zone !== 'receding-far') continue;
    const proj = projectRoadPointToRightWindowGlass(s.x, s.y, s.z);
    if (proj.winZ >= 0.1 && proj.winZ <= 2.45) {
      checkedCenterPoints += 1;
      assert.ok(
        proj.winY >= 0.70 && proj.winY <= 1.14,
        `road at winZ=${proj.winZ.toFixed(2)} must stay grounded on the snowy lane (winY=${proj.winY.toFixed(2)})`,
      );
      assert.ok(
        proj.winY >= prevWinY - 0.015,
        `road winY should rise smoothly toward horizon (prev=${prevWinY.toFixed(2)}, now=${proj.winY.toFixed(2)})`,
      );
      prevWinY = proj.winY;
    }
  }
  assert.ok(checkedCenterPoints >= 10, 'expected sufficient Window 2 road samples across center pane');
});

test('dead-end courtyard U-turn smoothly reverses a Window 2 car back into the return lane with zero jumps', () => {
  const state = createCourtyardTrafficState(2026);
  // Schedule the lead car inside Window 2 to execute a snowy courtyard dead-end U-turn
  const turnCar = state.cars[0];
  turnCar.progress = 0.72;
  turnCar.willTurnAround = true;
  const trackedId = turnCar.id;
  // Isolate to verify pure U-turn continuity without traffic interference
  state.cars = [turnCar];

  let sawTurning = false;
  let sawReversed = false;
  let maxStepJump = 0;
  let prevPose = evaluateCarWorldPose(turnCar.progress, turnCar.direction, turnCar.laneOffset, 0.74, turnCar.turnaroundPhase);

  for (let step = 0; step < 900; step++) {
    stepCourtyardTrafficState(state, 0.05);
    const active = state.cars.find((c) => c.id === trackedId);
    if (!active) break;

    if (active.turnaroundPhase > 0.05 && active.turnaroundPhase < 0.95) {
      sawTurning = true;
      assert.equal(active.opacity, 1, 'car must remain fully solid during courtyard U-turn');
    }
    if (sawTurning && active.turnaroundPhase === 0 && active.direction === -1) {
      sawReversed = true;
    }

    const pose = evaluateCarWorldPose(
      active.progress,
      active.direction,
      active.laneOffset,
      0.74,
      active.turnaroundPhase,
    );
    const distJump = Math.hypot(pose.x - prevPose.x, pose.y - prevPose.y, pose.z - prevPose.z);
    if (distJump > maxStepJump) maxStepJump = distJump;
    prevPose = pose;
  }

  assert.equal(sawTurning, true, 'car should execute the smooth dead-end U-turn in Window 2');
  assert.equal(sawReversed, true, 'car should seamlessly transition into the return lane (direction = -1)');
  assert.ok(
    maxStepJump < 0.25,
    `U-turn entry, apex, and exit must be C1 continuous without teleporting (maxJump=${maxStepJump.toFixed(3)})`,
  );
  assert.ok(
    state.totalCrossWindowCompletions >= 1,
    'reversed car should drive back through corner and Window 1 and exit cleanly behind the left wall',
  );
});
