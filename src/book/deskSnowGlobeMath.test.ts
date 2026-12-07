import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeDomeBezelGeometrySpec,
  computeSphereHorizontalRadiusAtY,
  evaluateMiniatureDomeClearance,
} from './deskSnowGlobeMath';
import { SNOWGLOBE_DESK_PLACEMENT } from './snowGlobeMath';

test('computeDomeBezelGeometrySpec seats the glass sphere flush into the brass collar with snow strictly inside', () => {
  const spec = computeDomeBezelGeometrySpec();
  const sphereRAtSeat = computeSphereHorizontalRadiusAtY(
    SNOWGLOBE_DESK_PLACEMENT.domeRadius,
    SNOWGLOBE_DESK_PLACEMENT.domeCenterY,
    spec.seatY,
  );

  assert.ok(Math.abs(spec.seatRadius - sphereRAtSeat) < 1e-6);
  assert.ok(spec.snowRimRadius < spec.seatRadius, 'snow floor must stay strictly inside the glass wall');
  assert.ok(
    spec.domeThetaLength > Math.PI * 0.65 && spec.domeThetaLength < Math.PI,
    'glass dome should wrap past equator down into the brass bezel without poking through wood',
  );
});

test('evaluateMiniatureDomeClearance confirms lush tree, snowman, and snow mound fit cleanly inside the glass dome', () => {
  const clearance = evaluateMiniatureDomeClearance();
  assert.equal(clearance.allInside, true);
  assert.ok(clearance.minRadialMargin > 0.015, `expected radial clearance > 0.015, got ${clearance.minRadialMargin}`);
});
