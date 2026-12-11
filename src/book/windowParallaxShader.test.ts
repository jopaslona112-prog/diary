import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clampParallaxVector,
  evaluateBackCourtyardDepth,
  evaluateRightStreetDepth,
  evaluateRightStreetHdRooflineV,
} from './windowParallaxShader';

test('Window 1 depth field separates sky, brick building facade, tall foreground spruce, and foreground snow', () => {
  const sky = evaluateBackCourtyardDepth(0.65, 0.10);
  const brickFacade = evaluateBackCourtyardDepth(0.65, 0.50);
  const spruce = evaluateBackCourtyardDepth(0.305, 0.42);
  const nearSnow = evaluateBackCourtyardDepth(0.55, 0.94);

  assert.ok(sky < 0.16, `Sky should sit deepest (got ${sky.toFixed(3)})`);
  assert.ok(
    brickFacade > sky + 0.25 && brickFacade < 0.58,
    `Brick apartment facade should sit in midground (got ${brickFacade.toFixed(3)})`,
  );
  assert.ok(
    spruce > brickFacade + 0.22,
    `Tall foreground spruce (${spruce.toFixed(3)}) must stand boldly in front of brick building (${brickFacade.toFixed(3)})`,
  );
  assert.ok(
    nearSnow > 0.85,
    `Bottom foreground snow (${nearSnow.toFixed(3)}) should sit closest to viewer`,
  );
});

test('Window 2 depth field tracks receding 5-story white building perspective, left shed, and curving road', () => {
  const sky = evaluateRightStreetDepth(0.70, 0.10);
  const farBuildingEnd = evaluateRightStreetDepth(0.56, 0.55);
  const nearBuildingCorner = evaluateRightStreetDepth(0.35, 0.42);
  const leftShed = evaluateRightStreetDepth(0.08, 0.56);
  const farRoad = evaluateRightStreetDepth(0.64, 0.64);
  const nearRoad = evaluateRightStreetDepth(0.28, 0.94);

  assert.ok(sky < 0.14, `Right-window sky should sit deepest (got ${sky.toFixed(3)})`);
  assert.ok(
    nearBuildingCorner > farBuildingEnd + 0.20,
    `Near 5-story corner (${nearBuildingCorner.toFixed(3)}) must be closer than receding far end (${farBuildingEnd.toFixed(3)})`,
  );
  assert.ok(
    leftShed > nearBuildingCorner + 0.08,
    `Foreground left wooden shed (${leftShed.toFixed(3)}) must occlude building (${nearBuildingCorner.toFixed(3)})`,
  );
  assert.ok(
    nearRoad > farRoad + 0.40,
    `Snow road depth must ramp smoothly from far vanishing point (${farRoad.toFixed(3)}) to near snow (${nearRoad.toFixed(3)})`,
  );
});

test('Window 2 HD roofline slopes realistically from front parapet peak down to street horizon', () => {
  const peak = evaluateRightStreetHdRooflineV(0.37);
  const farEnd = evaluateRightStreetHdRooflineV(0.59);
  const horizon = evaluateRightStreetHdRooflineV(0.85);

  assert.ok(peak < 0.20, `Front 5-story parapet peak should be high in frame (got ${peak.toFixed(3)})`);
  assert.ok(farEnd > peak + 0.25, 'Receding roof should slope downward toward distance');
  assert.ok(horizon > farEnd, 'Right horizon should sit below far building roofline');
});

test('depth fields stay strictly bounded [0..1] and parallax vector clamping handles edge inputs', () => {
  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 20; j++) {
      const u = i / 20;
      const v = j / 20;
      const d1 = evaluateBackCourtyardDepth(u, v);
      const d2 = evaluateRightStreetDepth(u, v);
      assert.ok(d1 >= 0 && d1 <= 1, `Back depth out of bounds: ${d1}`);
      assert.ok(d2 >= 0 && d2 <= 1, `Right depth out of bounds: ${d2}`);
    }
  }

  assert.deepEqual(clampParallaxVector(2.5, -3.1), [1, -1]);
  assert.deepEqual(clampParallaxVector(Number.NaN, 0.4), [0, 0.4]);
});
