import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMERA_CONTROL_LIMITS,
  evaluateTwoFingerTwistDelta,
  normalizeAngleDelta,
  orbitPositionAroundTargetYaw,
} from './cameraTouchMath';

test('normalizeAngleDelta wraps angles across the +/-PI seam', () => {
  const wrappedPos = normalizeAngleDelta(Math.PI * 1.9);
  assert.ok(Math.abs(wrappedPos - -Math.PI * 0.1) < 1e-6);

  const wrappedNeg = normalizeAngleDelta(-Math.PI * 1.9);
  assert.ok(Math.abs(wrappedNeg - Math.PI * 0.1) < 1e-6);
});

test('evaluateTwoFingerTwistDelta ignores pure translation and pure pinch-zoom', () => {
  // Pure two-finger pan (both fingers shift right & up identically)
  const panDelta = evaluateTwoFingerTwistDelta(
    { x: 100, y: 200 },
    { x: 220, y: 200 },
    { x: 145, y: 170 },
    { x: 265, y: 170 },
  );
  assert.equal(panDelta, 0);

  // Pure pinch-out zoom along the same horizontal axis
  const pinchDelta = evaluateTwoFingerTwistDelta(
    { x: 120, y: 200 },
    { x: 200, y: 200 },
    { x: 80, y: 200 },
    { x: 240, y: 200 },
  );
  assert.equal(pinchDelta, 0);
});

test('evaluateTwoFingerTwistDelta produces smooth signed twist for clockwise & counter-clockwise rotation', () => {
  const cw = evaluateTwoFingerTwistDelta(
    { x: 100, y: 200 },
    { x: 200, y: 200 },
    { x: 102, y: 185 },
    { x: 198, y: 215 },
  );
  assert.ok(cw > 0.25 && cw < 0.35, `Expected positive twist, got ${cw}`);

  const ccw = evaluateTwoFingerTwistDelta(
    { x: 100, y: 200 },
    { x: 200, y: 200 },
    { x: 102, y: 215 },
    { x: 198, y: 185 },
  );
  assert.ok(ccw < -0.25 && ccw > -0.35, `Expected negative twist, got ${ccw}`);
});

test('orbitPositionAroundTargetYaw preserves radius & height and lets camera face right window', () => {
  const target: [number, number, number] = [0, 1.5, 0];
  const startCam: [number, number, number] = [0, 2.2, 4.0];

  // Rotate left-around-target (negative azimuth) so camera looks straight toward +X right window
  const facingRight = orbitPositionAroundTargetYaw(startCam, target, -Math.PI * 0.5);
  assert.ok(Math.abs(facingRight[0] - -4.0) < 1e-5);
  assert.ok(Math.abs(facingRight[1] - 2.2) < 1e-5);
  assert.ok(Math.abs(facingRight[2]) < 1e-5);

  // Excessive rotation clamps cleanly to max/min azimuth
  const clamped = orbitPositionAroundTargetYaw(startCam, target, -Math.PI * 2);
  const az = Math.atan2(clamped[0] - target[0], clamped[2] - target[2]);
  assert.ok(Math.abs(az - CAMERA_CONTROL_LIMITS.minAzimuth) < 1e-5);
});
