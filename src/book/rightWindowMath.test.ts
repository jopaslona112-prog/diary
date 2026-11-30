import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluateRightVistaCurveX,
  gradeRightVistaPixel,
  projectRightWindowSightline,
  RIGHT_WINDOW_BOUNDS,
  RIGHT_WINDOW_PERSPECTIVE_QUAD,
} from './rightWindowMath';
import { EXTENDED_DESK_METRICS } from './troyDioramaMath';

test('RIGHT_WINDOW_BOUNDS sits cleanly on the right room wall clear of the desk', () => {
  assert.ok(
    RIGHT_WINDOW_BOUNDS.wallInnerX > EXTENDED_DESK_METRICS.deskRightX + 2.0,
    'Right window wall should sit well clear of the desk right edge',
  );
  assert.ok(RIGHT_WINDOW_BOUNDS.glassX > RIGHT_WINDOW_BOUNDS.wallInnerX);
  assert.ok(RIGHT_WINDOW_BOUNDS.vistaDistanceX > RIGHT_WINDOW_BOUNDS.glassX + 4.0);
  assert.ok(RIGHT_WINDOW_BOUNDS.snowBounds.xMin > RIGHT_WINDOW_BOUNDS.glassX);
  assert.ok(RIGHT_WINDOW_BOUNDS.snowBounds.xMax < RIGHT_WINDOW_BOUNDS.vistaDistanceX);
});

test('RIGHT_WINDOW_PERSPECTIVE_QUAD applies subtle top keystone straightening inside [0, 1]', () => {
  const { topLeft, topRight, bottomLeft, bottomRight } = RIGHT_WINDOW_PERSPECTIVE_QUAD;
  const topWidth = topRight.x - topLeft.x;
  const bottomWidth = bottomRight.x - bottomLeft.x;
  assert.ok(topWidth < bottomWidth, 'Top should be slightly narrower to straighten upward-converging verticals');
  assert.ok(topLeft.x >= 0 && topRight.x <= 1);
  assert.ok(bottomLeft.y > topLeft.y && bottomRight.y <= 1);
});

test('evaluateRightVistaCurveX bows smoothly concave toward the room at edges', () => {
  const center = evaluateRightVistaCurveX(0.5);
  const left = evaluateRightVistaCurveX(0.0);
  const right = evaluateRightVistaCurveX(1.0);
  assert.equal(center, RIGHT_WINDOW_BOUNDS.vistaDistanceX);
  assert.ok(Math.abs(left - right) < 1e-6);
  assert.ok(left < center, 'Outer flanks should curve inward toward the room');
});

test('right window exterior backdrop covers primary sightlines from interior room views', () => {
  const { backZ, frontZ, bottomY, topY, vistaWidthZ, vistaHeightY, vistaCenterY, centerZ } =
    RIGHT_WINDOW_BOUNDS;
  const zMin = centerZ - vistaWidthZ * 0.5;
  const zMax = centerZ + vistaWidthZ * 0.5;
  const yMin = vistaCenterY - vistaHeightY * 0.5;
  const yMax = vistaCenterY + vistaHeightY * 0.5;

  const [camX, camY, camZ] = RIGHT_WINDOW_BOUNDS.cameraPos;
  for (const wy of [bottomY + 0.15, topY - 0.15]) {
    for (const wz of [backZ + 0.15, frontZ - 0.15]) {
      const hit = projectRightWindowSightline(camX, camY, camZ, wy, wz);
      assert.ok(hit.z >= zMin && hit.z <= zMax, `Z hit ${hit.z} outside [${zMin}, ${zMax}]`);
      assert.ok(hit.y >= yMin && hit.y <= yMax, `Y hit ${hit.y} outside [${yMin}, ${yMax}]`);
    }
  }
});

test('gradeRightVistaPixel keeps snow bright in daylight and cool-luminous in lamp/twilight', () => {
  const day = gradeRightVistaPixel(220, 224, 230, 0.5, 0.7, 'daylight');
  const lamp = gradeRightVistaPixel(220, 224, 230, 0.5, 0.7, 'lamp');
  const twilight = gradeRightVistaPixel(220, 224, 230, 0.5, 0.7, 'twilight');

  assert.ok(day[2] >= day[0], 'Daylight snow should stay clean/cool');
  assert.ok(lamp[2] > lamp[0], 'Lamp blue-hour grading should shift exterior toward cool winter evening');
  assert.ok(lamp[2] > 180, 'Lamp blue-hour snow should remain bright and clearly legible');
  assert.ok(twilight[0] < lamp[0], 'Twilight should be deeper than lamp evening');
});
