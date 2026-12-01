import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateRightShadeGeometry,
  resolveRightWindowBloodShadeTarget,
  RIGHT_WINDOW_SHADE_LAYOUT,
  stepRightShadeSpring,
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
