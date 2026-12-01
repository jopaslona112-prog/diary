import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWL_FLIGHT_CONFIG,
  STREETLAMP_LAYOUT,
  evaluateTwilightOwlPose,
  stepTwilightOwlState,
  type OwlFlightStateData,
} from './twilightOwlMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('STREETLAMP_LAYOUT frames the outdoor lantern and owl perch cleanly inside the main panoramic window', () => {
  // Trace ray from studio camera (-0.52, 4.24, 5.96) to perched owl head through window glass (z = -2.452)
  const camX = -0.52;
  const camY = 4.24;
  const camZ = 5.96;
  const sashZ = WINDOW_ROOM_BOUNDS.windowGlassZ + 0.048;
  const owlHeadY = STREETLAMP_LAYOUT.perchWorldY + 0.34;
  const t = (camZ - sashZ) / (camZ - STREETLAMP_LAYOUT.perchWorldZ);
  const winX = camX + t * (STREETLAMP_LAYOUT.perchWorldX - camX);
  const winY = camY + t * (owlHeadY - camY);

  const windowW = WINDOW_ROOM_BOUNDS.windowRightX - WINDOW_ROOM_BOUNDS.windowLeftX;
  const leftMullionX = WINDOW_ROOM_BOUNDS.windowLeftX + windowW * 0.24;
  const rightMullionX = WINDOW_ROOM_BOUNDS.windowRightX - windowW * 0.24;

  assert.ok(winX > leftMullionX + 0.25 && winX < rightMullionX - 0.25, `winX=${winX} should sit inside open center bay`);
  assert.ok(winY > WINDOW_ROOM_BOUNDS.windowBottomY + 0.4 && winY < 1.90, `winY=${winY} should sit below transom bar`);
});

test('twilight owl flies in smoothly on twilight, perches on the streetlamp with a glowing eye, and departs on daylight', () => {
  let state: OwlFlightStateData = { state: 'away', flightProgress: 0, targetTwilight: false };
  const initialPose = evaluateTwilightOwlPose(state, 0);
  assert.equal(initialPose.visible, false);
  assert.equal(initialPose.eyeGlowIntensity, 0);

  // Switch to twilight: owl starts arriving
  state = stepTwilightOwlState(state, true, 0.2);
  assert.equal(state.state, 'arriving');
  const midFlight = evaluateTwilightOwlPose(state, 1.0);
  assert.equal(midFlight.visible, true);
  assert.ok(midFlight.wingFold < 0.5, 'wings should be spread in flight');

  // Advance until perched on streetlamp
  for (let i = 0; i < 30; i++) {
    state = stepTwilightOwlState(state, true, 0.12);
  }
  assert.equal(state.state, 'perched');

  const perched = evaluateTwilightOwlPose(state, 2.0);
  assert.equal(perched.visible, true);
  assert.equal(perched.wingFold, 1, 'wings should fold snugly when perched');
  assert.ok(Math.abs(perched.x - STREETLAMP_LAYOUT.perchWorldX) < 0.001);
  assert.ok(Math.abs(perched.y - STREETLAMP_LAYOUT.perchWorldY) < 0.02);
  assert.ok(Math.abs(perched.z - STREETLAMP_LAYOUT.perchWorldZ) < 0.001);
  assert.ok(perched.eyeGlowIntensity > 0.85, 'perched twilight owl eye must glow brightly');

  // Switch away from twilight (back to lamp/daylight): owl departs cleanly
  state = stepTwilightOwlState(state, false, 0.2);
  assert.equal(state.state, 'departing');
  for (let i = 0; i < 30; i++) {
    state = stepTwilightOwlState(state, false, 0.12);
  }
  assert.equal(state.state, 'away');
  assert.equal(evaluateTwilightOwlPose(state, 10.0).visible, false);
  assert.ok(OWL_FLIGHT_CONFIG.arriveDurationSec > 1.5);
});
