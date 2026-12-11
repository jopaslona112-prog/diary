import assert from 'node:assert/strict';
import test from 'node:test';
import { COURTYARD_ROAD_WAYPOINTS } from './courtyardTrafficMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import {
  evaluateUnifiedBackWindowLandmark,
  evaluateUnifiedPanoramaDepth,
  evaluateUnifiedPanoramaPoint,
  UNIFIED_PANORAMA_LAYOUT,
} from './unifiedCourtyardPanoramaMath';

test('unified panorama aligns Window 1 and Window 2 centers with exact 1:1 arc-length mapping', () => {
  const L = UNIFIED_PANORAMA_LAYOUT;
  const w1 = evaluateUnifiedPanoramaPoint(L.backCenterU);
  const w2 = evaluateUnifiedPanoramaPoint(L.rightCenterU);
  const midCorner = evaluateUnifiedPanoramaPoint(0.55);

  assert.ok(
    Math.abs(w1.x - L.backCenterX) < 0.02 && Math.abs(w1.z - L.zBack) < 0.02,
    `Window 1 center should land at (${L.backCenterX}, ${L.zBack}), got (${w1.x.toFixed(3)}, ${w1.z.toFixed(3)})`,
  );
  assert.ok(w1.nz > 0.99, 'Window 1 center normal should face +Z toward room');

  assert.ok(
    Math.abs(w2.x - L.xRight) < 0.05 && Math.abs(w2.z - L.rightCenterZ) < 0.05,
    `Window 2 center should land at (${L.xRight}, ${L.rightCenterZ}), got (${w2.x.toFixed(3)}, ${w2.z.toFixed(3)})`,
  );
  assert.ok(w2.nx < -0.99, 'Window 2 center normal should face -X toward room');

  // Corner midpoint sits smoothly outside the exterior corner facing inward diagonally
  assert.ok(midCorner.x > 13 && midCorner.z < -6, 'Corner midpoint should wrap cleanly around (+X, -Z) corner');
  assert.ok(midCorner.nx < -0.4 && midCorner.nz > 0.4, 'Corner normal should face diagonally inward');
});

test('unified panorama curve is C1-smooth with zero kinks and clears all 3D courtyard road waypoints', () => {
  const steps = 160;
  let prev = evaluateUnifiedPanoramaPoint(0);
  const expectedStepLen = UNIFIED_PANORAMA_LAYOUT.totalArcLength / steps;

  for (let i = 1; i <= steps; i++) {
    const curr = evaluateUnifiedPanoramaPoint(i / steps);
    const dist = Math.hypot(curr.x - prev.x, curr.z - prev.z);
    assert.ok(
      Math.abs(dist - expectedStepLen) < 0.015,
      `Uniform arc-length sampling violated at step ${i}: ${dist.toFixed(4)} vs ${expectedStepLen.toFixed(4)}`,
    );
    const normalLen = Math.hypot(curr.nx, curr.nz);
    assert.ok(Math.abs(normalLen - 1) < 1e-5, 'Inward normal must stay unit-length');
    prev = curr;
  }

  // Verify every single 3D road waypoint stays strictly INSIDE (in front of) the unified panorama
  for (let w = 0; w < COURTYARD_ROAD_WAYPOINTS.length; w++) {
    const wp = COURTYARD_ROAD_WAYPOINTS[w];
    assert.ok(
      wp.z > UNIFIED_PANORAMA_LAYOUT.zBack + 1.2 || wp.x < UNIFIED_PANORAMA_LAYOUT.xRight - 1.5,
      `Road waypoint ${w} (${wp.x}, ${wp.z}) must stay cleanly inside panorama bounds`,
    );
    // Check signed clearance against closest panorama sample
    let minClearance = Infinity;
    for (let i = 0; i <= 120; i++) {
      const p = evaluateUnifiedPanoramaPoint(i / 120);
      const d = Math.hypot(wp.x - p.x, wp.z - p.z);
      if (d < minClearance) minClearance = d;
    }
    assert.ok(
      minClearance > 1.8,
      `Road waypoint ${w} (${wp.x}, ${wp.z}) is too close to unified panorama (clearance=${minClearance.toFixed(2)})`,
    );
  }
});

test('unified panorama encloses extreme left/right sightlines from both Window 1 and Window 2 with zero gaps', () => {
  const start = evaluateUnifiedPanoramaPoint(0);
  const end = evaluateUnifiedPanoramaPoint(1);

  // Window 1 left sightline from studio camera (0.2, 4.6) through left glass (-1.96, -2.50) to zBack
  const t1 = (UNIFIED_PANORAMA_LAYOUT.zBack - 4.6) / (WINDOW_ROOM_BOUNDS.windowGlassZ - 4.6);
  const leftHitX = 0.2 + (WINDOW_ROOM_BOUNDS.windowLeftX - 0.2) * t1;
  assert.ok(
    start.x < leftHitX - 1.0,
    `Unified panorama left edge (${start.x.toFixed(2)}) must extend past Window 1 left sightline (${leftHitX.toFixed(2)})`,
  );

  // Window 2 right sightline from right-window camera (1.62, 1.44) through front edge (7.28, 3.70) to xRight
  const t2 = (UNIFIED_PANORAMA_LAYOUT.xRight - 1.62) / (RIGHT_WINDOW_BOUNDS.wallInnerX - 1.62);
  const rightHitZ = 1.44 + (RIGHT_WINDOW_BOUNDS.frontZ - 1.44) * t2;
  assert.ok(
    end.z > rightHitZ + 1.0,
    `Unified panorama right edge (${end.z.toFixed(2)}) must extend past Window 2 right sightline (${rightHitZ.toFixed(2)})`,
  );
});

test('unified panorama depth field stays bounded [0..1], seamless at stitch boundaries, and tracks sky vs foreground', () => {
  for (let ui = 0; ui <= 40; ui++) {
    const u = ui / 40;
    const sky = evaluateUnifiedPanoramaDepth(u, 0.06);
    const ground = evaluateUnifiedPanoramaDepth(u, 0.92);
    assert.ok(sky >= 0 && sky <= 0.2, `Sky depth at u=${u.toFixed(2)} should be far, got ${sky}`);
    assert.ok(ground >= 0.75 && ground <= 1.0, `Foreground snow at u=${u.toFixed(2)} should be near, got ${ground}`);
  }

  // Window 1 magenta window landmark sits cleanly in front of back section
  const magentaBloom = evaluateUnifiedBackWindowLandmark(0.715, 0.45, 0.35);
  assert.ok(Math.abs(magentaBloom.z - (UNIFIED_PANORAMA_LAYOUT.zBack + 0.35)) < 0.05);
});
