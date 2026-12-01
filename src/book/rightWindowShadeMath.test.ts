import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createInitialRightShadeAliveState,
  evaluateRightShadeGeometry,
  resolveRightWindowBloodShadeTarget,
  RIGHT_SHADE_FACE_LANDMARKS,
  RIGHT_WINDOW_SHADE_LAYOUT,
  stepRightShadeAliveState,
  stepRightShadeSpring,
  triggerRightShadeAliveState,
} from './rightWindowShadeMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';

test('right-window Blood Moon shade layout sits cleanly in front of mullions and behind sill candles', () => {
  const sashZ = -RIGHT_WINDOW_BOUNDS.wallDepth + 0.048; // -0.392
  const garlandZ = sashZ + 0.072; // -0.320
  const nearestCandleBackZ = -0.14 - 0.086; // -0.226

  assert.ok(
    RIGHT_WINDOW_SHADE_LAYOUT.localZ > garlandZ + 0.04,
    'shade must sit cleanly in front of mullions and fairy light garland',
  );
  assert.ok(
    RIGHT_WINDOW_SHADE_LAYOUT.localZ < nearestCandleBackZ - 0.01,
    'shade must sit cleanly behind the windowsill candles',
  );
  assert.ok(
    RIGHT_WINDOW_SHADE_LAYOUT.width <= RIGHT_WINDOW_BOUNDS.width,
    'shade width fits inside the recessed right-window opening',
  );
  assert.ok(
    RIGHT_WINDOW_SHADE_LAYOUT.bottomY >= RIGHT_WINDOW_BOUNDS.sillY + 0.04,
    'fully closed shade rests cleanly above the walnut sill surface',
  );
});

test('evaluateRightShadeGeometry unrolls cleanly from top to sill without vertical UV squashing', () => {
  const openState = evaluateRightShadeGeometry(0);
  assert.equal(openState.visible, false);
  assert.equal(openState.dropHeight, 0);

  const halfState = evaluateRightShadeGeometry(0.5);
  assert.equal(halfState.visible, true);
  assert.ok(Math.abs(halfState.dropHeight - RIGHT_WINDOW_SHADE_LAYOUT.fullHeight * 0.5) < 1e-6);
  assert.ok(Math.abs(halfState.topUvV - halfState.bottomUvV - 0.5) < 1e-6);
  assert.ok(halfState.rollerRotationRad > 0);

  const closedState = evaluateRightShadeGeometry(1);
  assert.equal(closedState.visible, true);
  assert.ok(Math.abs(closedState.dropHeight - RIGHT_WINDOW_SHADE_LAYOUT.fullHeight) < 1e-6);
  assert.ok(Math.abs(closedState.bottomBarY - RIGHT_WINDOW_SHADE_LAYOUT.bottomY) < 1e-6);
  assert.equal(closedState.topUvV, 1);
  assert.equal(closedState.bottomUvV, 0);
});

test('right-window shade activates only in twilight Blood Moon and springs smoothly closed and open', () => {
  assert.equal(resolveRightWindowBloodShadeTarget('lamp', false), false);
  assert.equal(resolveRightWindowBloodShadeTarget('lamp', true), false);
  assert.equal(resolveRightWindowBloodShadeTarget('daylight', true), false);
  assert.equal(resolveRightWindowBloodShadeTarget('twilight', false), false);
  assert.equal(resolveRightWindowBloodShadeTarget('twilight', true), true);

  let val = 0;
  let vel = 0;
  let settled = false;
  for (let i = 0; i < 90; i++) {
    const next = stepRightShadeSpring(val, 1, vel, 1 / 60);
    val = next.value;
    vel = next.velocity;
    settled = next.settled;
  }
  assert.equal(settled, true);
  assert.equal(val, 1);

  for (let i = 0; i < 90; i++) {
    const next = stepRightShadeSpring(val, 0, vel, 1 / 60);
    val = next.value;
    vel = next.velocity;
    settled = next.settled;
  }
  assert.equal(settled, true);
  assert.equal(val, 0);
});

test('living portrait facial landmarks sit strictly inside the caption-safe band', () => {
  const { leftEye, rightEye, mouth, captionSafeMinV, captionSafeMaxV } = RIGHT_SHADE_FACE_LANDMARKS;
  assert.ok(leftEye.u < rightEye.u, 'left eye sits to the left of right eye');
  assert.ok(leftEye.v > captionSafeMinV && leftEye.v < captionSafeMaxV);
  assert.ok(rightEye.v > captionSafeMinV && rightEye.v < captionSafeMaxV);
  assert.ok(mouth.v > captionSafeMinV && mouth.v < leftEye.v);
});

test('living portrait stays dormant until clicked, animates with gaze/blinks/pulses, and resets on shade exit', () => {
  let state = createInitialRightShadeAliveState();
  assert.equal(state.alive, false);
  assert.equal(state.clickCount, 0);

  // Stepping while dormant keeps portrait still
  state = stepRightShadeAliveState(
    state,
    { shadeActive: true, hovered: true, pointerU: 0.9, pointerV: 0.8 },
    0.05,
    2.0,
  );
  assert.equal(state.alive, false);
  assert.equal(state.aliveBlend, 0);
  assert.equal(state.forwardBulge, 0);

  // First click brings portrait to life with a wake-up "Бу!" pulse
  const wake = triggerRightShadeAliveState(state);
  assert.equal(wake.isWakeUp, true);
  assert.equal(wake.state.alive, true);
  assert.equal(wake.state.clickCount, 1);
  assert.equal(wake.state.booPulse, 1.0);
  state = wake.state;

  // Hovering right makes eyes smoothly track right; hovering left makes eyes track left
  let maxBlink = 0;
  let maxBulge = 0;
  let t = 0;
  for (let i = 0; i < 80; i++) {
    t += 1 / 30;
    state = stepRightShadeAliveState(
      state,
      { shadeActive: true, hovered: true, pointerU: 0.92, pointerV: 0.72 },
      1 / 30,
      t,
    );
    maxBlink = Math.max(maxBlink, state.blinkAmount);
    maxBulge = Math.max(maxBulge, state.forwardBulge);
  }
  assert.ok(state.aliveBlend > 0.95, 'aliveBlend ramps smoothly toward 1');
  assert.ok(state.gazeX > 0.65 && state.gazeX <= 1, 'eyes track right pointer smoothly');
  assert.ok(maxBlink > 0.5 && maxBlink <= 1, 'portrait performs full blinks within [0..1]');
  assert.ok(maxBulge > 0.04, 'portrait bulges forward on wake-up pulse');

  for (let i = 0; i < 45; i++) {
    t += 1 / 30;
    state = stepRightShadeAliveState(
      state,
      { shadeActive: true, hovered: true, pointerU: 0.1, pointerV: 0.45 },
      1 / 30,
      t,
    );
  }
  assert.ok(state.gazeX < -0.65 && state.gazeX >= -1, 'eyes track left pointer smoothly');

  // Second click triggers another pulse without marking as first wake-up
  const second = triggerRightShadeAliveState(state);
  assert.equal(second.isWakeUp, false);
  assert.equal(second.state.clickCount, 2);
  assert.equal(second.state.booPulse, 1.0);

  // Leaving Blood Moon resets cleanly to dormant
  const reset = stepRightShadeAliveState(
    second.state,
    { shadeActive: false, hovered: false, pointerU: 0.5, pointerV: 0.5 },
    1 / 30,
    t + 0.1,
  );
  assert.equal(reset.alive, false);
  assert.equal(reset.clickCount, 0);
  assert.equal(reset.aliveBlend, 0);
  assert.equal(reset.forwardBulge, 0);
});

