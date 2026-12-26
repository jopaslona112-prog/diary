import test from 'node:test';
import assert from 'node:assert/strict';
import { TWILIGHT_MOON_LAYOUT } from './twilightMoonMath';
import {
  TWILIGHT_SANTA_FLIGHT,
  evaluateSantaFlightPose,
  evaluateSantaTrailParticle,
  getSantaCaptionForClick,
} from './twilightSantaMath';

test('Santa sleigh is hidden outside Twilight mode', () => {
  const pose = evaluateSantaFlightPose(6.0, false, false);
  assert.equal(pose.visible, false);
  assert.equal(pose.opacity, 0);
});

test('Santa sleigh enters after a calm breather and glides swiftly across the Moon', () => {
  const entryPose = evaluateSantaFlightPose(
    TWILIGHT_SANTA_FLIGHT.initialEntryPhaseSec,
    true,
    false,
  );
  assert.equal(entryPose.visible, false);

  // Halfway through active flight, Santa passes smoothly near the Full Moon X and above roofline
  const midClock = TWILIGHT_SANTA_FLIGHT.flightDurationSec * 0.5;
  const midPose = evaluateSantaFlightPose(midClock, true, false);
  assert.equal(midPose.visible, true);
  assert.ok(midPose.opacity > 0.85, `expected crisp mid-flight opacity, got ${midPose.opacity}`);
  assert.ok(
    Math.abs(midPose.x - TWILIGHT_MOON_LAYOUT.worldX) < 0.35,
    `expected mid-flight X (${midPose.x}) near Moon X (${TWILIGHT_MOON_LAYOUT.worldX})`,
  );
  assert.ok(
    Math.abs(midPose.y - TWILIGHT_MOON_LAYOUT.worldY) < 0.35,
    `expected mid-flight Y (${midPose.y}) right at the Full Moon elevation (${TWILIGHT_MOON_LAYOUT.worldY})`,
  );
  assert.ok(
    midPose.z > TWILIGHT_MOON_LAYOUT.worldZ && midPose.z < TWILIGHT_MOON_LAYOUT.worldZ + 0.25,
    `expected Santa Z (${midPose.z}) distant right in front of Moon Z (${TWILIGHT_MOON_LAYOUT.worldZ})`,
  );
  assert.ok(
    TWILIGHT_SANTA_FLIGHT.flightDurationSec <= 7.0,
    `expected swift flyby duration, got ${TWILIGHT_SANTA_FLIGHT.flightDurationSec}s`,
  );
  const pauseDuration =
    TWILIGHT_SANTA_FLIGHT.cycleDurationSec - TWILIGHT_SANTA_FLIGHT.flightDurationSec;
  assert.ok(
    pauseDuration >= 40,
    `expected rare flybys with at least 40s quiet interval, got ${pauseDuration}s`,
  );
});

test('Santa stays hidden during the long quiet interval between cycles and respects reduced-motion mode', () => {
  const earlyPausePose = evaluateSantaFlightPose(
    TWILIGHT_SANTA_FLIGHT.flightDurationSec + 1.5,
    true,
    false,
  );
  assert.equal(earlyPausePose.visible, false);

  const midPausePose = evaluateSantaFlightPose(
    TWILIGHT_SANTA_FLIGHT.flightDurationSec + 25.0,
    true,
    false,
  );
  assert.equal(midPausePose.visible, false);

  const reducedPose = evaluateSantaFlightPose(22.0, true, true);
  assert.equal(reducedPose.visible, true);
  assert.ok(reducedPose.opacity > 0.9);
});

test('Golden stardust trail follows strictly behind the sleigh runners', () => {
  const sleighX = 1.2;
  const sleighY = 3.9;
  const sleighZ = TWILIGHT_SANTA_FLIGHT.worldZ;

  for (let i = 0; i < 16; i++) {
    const p = evaluateSantaTrailParticle(i, 16, 4.2, sleighX, sleighY, sleighZ, 1, 0);
    assert.ok(p.x < sleighX - 0.7, `expected trail particle ${i} behind sleigh, got ${p.x}`);
    assert.ok(p.alpha >= 0 && p.alpha <= 1);
  }
});

test('Santa click captions cycle cleanly in Russian', () => {
  const first = getSantaCaptionForClick(0);
  const second = getSantaCaptionForClick(1);
  assert.ok(first.length > 8);
  assert.notEqual(first, second);
});
