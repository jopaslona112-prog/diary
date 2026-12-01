import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTwilightStarField,
  evaluateBackWindowSkylineY,
  evaluateRightWindowSkylineY,
  evaluateStarTwinkleIntensity,
  isClearOfTwilightMoon,
  stepTwilightStarsVisualState,
  TWILIGHT_STARS_CONFIG,
} from './twilightStarsMath';
import { TWILIGHT_MOON_LAYOUT } from './twilightMoonMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('twilight starfield generates deterministic buffers with clean skyline and Moon clearance', () => {
  const fieldA = createTwilightStarField(20261201);
  const fieldB = createTwilightStarField(20261201);

  assert.equal(fieldA.count, fieldB.count);
  assert.equal(fieldA.zoneCounts.backWindow, TWILIGHT_STARS_CONFIG.backWindowCount);
  assert.equal(fieldA.zoneCounts.rightWindow, TWILIGHT_STARS_CONFIG.rightWindowCount);
  assert.equal(fieldA.zoneCounts.upperDome, TWILIGHT_STARS_CONFIG.upperDomeCount);
  assert.equal(fieldA.positions.length, fieldA.count * 3);
  assert.equal(fieldA.colors.length, fieldA.count * 3);
  assert.equal(fieldA.sizes.length, fieldA.count);
  assert.equal(fieldA.phases.length, fieldA.count);
  assert.equal(fieldA.speeds.length, fieldA.count);
  assert.equal(fieldA.twinkleDepths.length, fieldA.count);
  assert.equal(fieldA.kinds.length, fieldA.count);

  // Determinism check
  for (let i = 0; i < fieldA.positions.length; i++) {
    assert.equal(fieldA.positions[i], fieldB.positions[i]);
    assert.ok(Number.isFinite(fieldA.positions[i]));
  }

  // Every back-window star clears the apartment roof ridge, spruce spire, Moon disc, and stays outside glass
  for (let i = 0; i < fieldA.zoneCounts.backWindow; i++) {
    const x = fieldA.positions[i * 3];
    const y = fieldA.positions[i * 3 + 1];
    const z = fieldA.positions[i * 3 + 2];
    const minSkyY = evaluateBackWindowSkylineY(x);
    assert.ok(y >= minSkyY - 1e-5, `back star ${i} at (${x}, ${y}) should clear skyline ${minSkyY}`);
    assert.ok(isClearOfTwilightMoon(x, y), `back star ${i} at (${x}, ${y}) must clear the Moon disc`);
    assert.ok(z < WINDOW_ROOM_BOUNDS.windowGlassZ - 2.0, `back star ${i} must sit outside the window glass`);
  }

  // Verify Moon center itself is properly rejected by clearance check
  assert.equal(isClearOfTwilightMoon(TWILIGHT_MOON_LAYOUT.worldX, TWILIGHT_MOON_LAYOUT.worldY), false);

  // Every right-window star clears the concrete parapet and winter treeline
  const rightStart = fieldA.zoneCounts.backWindow;
  const rightEnd = rightStart + fieldA.zoneCounts.rightWindow;
  for (let i = rightStart; i < rightEnd; i++) {
    const x = fieldA.positions[i * 3];
    const y = fieldA.positions[i * 3 + 1];
    const z = fieldA.positions[i * 3 + 2];
    const minSkyY = evaluateRightWindowSkylineY(z);
    assert.ok(y >= minSkyY - 1e-5, `right star ${i} at (${x}, ${y}, ${z}) should clear skyline ${minSkyY}`);
    assert.ok(x > 11.0, `right star ${i} should sit outside the right window glass`);
  }
});

test('star twinkle pulsation curve stays bounded and oscillates smoothly over time', () => {
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let t = 0; t <= 12; t += 0.05) {
    const intensity = evaluateStarTwinkleIntensity(t, 1.35, 1.6, 0.58);
    assert.ok(Number.isFinite(intensity));
    assert.ok(intensity > 0.25 && intensity <= 1.30, `intensity ${intensity} out of soft pulsation bounds`);
    if (intensity < minVal) minVal = intensity;
    if (intensity > maxVal) maxVal = intensity;
  }

  // Meaningful soft pulsation contrast between dimmed trough and glowing crest
  assert.ok(maxVal - minVal >= 0.45, `expected noticeable twinkle range, got ${maxVal - minVal}`);
});

test('twilight stars visual state fades in during twilight, blends Blood Moon, and hides in other moods', () => {
  // Entering twilight
  let opacity = 0;
  let bloodBlend = 0;
  for (let i = 0; i < 60; i++) {
    const next = stepTwilightStarsVisualState(opacity, bloodBlend, true, false, 0.05);
    opacity = next.opacity;
    bloodBlend = next.bloodBlend;
  }
  assert.ok(opacity > 0.99);
  assert.equal(bloodBlend, 0);

  // Activating Blood Moon in twilight
  for (let i = 0; i < 45; i++) {
    const next = stepTwilightStarsVisualState(opacity, bloodBlend, true, true, 0.05);
    opacity = next.opacity;
    bloodBlend = next.bloodBlend;
  }
  assert.ok(bloodBlend > 0.98);

  // Leaving twilight resets visibility and crimson tint cleanly
  let visible = true;
  for (let i = 0; i < 45; i++) {
    const next = stepTwilightStarsVisualState(opacity, bloodBlend, false, false, 0.05);
    opacity = next.opacity;
    bloodBlend = next.bloodBlend;
    visible = next.visible;
  }
  assert.equal(visible, false);
  assert.equal(opacity, 0);
  assert.ok(bloodBlend < 0.02);
});
