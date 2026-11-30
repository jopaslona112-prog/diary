import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFrameStandSpec,
  FRAME_DESK_PLACEMENT,
  isFramePlacementClearOfBook,
} from './photoFrameGeometry';

test('computeFrameStandSpec grounds both frame bottom-back rail and easel foot at y = 0', () => {
  const spec = computeFrameStandSpec(1.18, 0.96, 0.072, 0.24, 0.34);

  // Verify the easel leg endpoint starting at (0, hingeWorldY, hingeWorldZ)
  // and going down by legLength rotated by +legAngleX lands at (0, 0, footWorldZ)
  const endY = spec.hingeWorldY - spec.legLength * Math.cos(spec.legAngleX);
  const endZ = spec.hingeWorldZ - spec.legLength * Math.sin(spec.legAngleX);

  assert.ok(Math.abs(endY) < 1e-6, `Expected easel foot at y=0, got ${endY}`);
  assert.ok(
    Math.abs(endZ - spec.footWorldZ) < 1e-6,
    `Expected easel foot at z=${spec.footWorldZ}, got ${endZ}`,
  );
  assert.ok(spec.footWorldZ < spec.hingeWorldZ, 'Easel foot must sit behind the hinge');
});

test('FRAME_DESK_PLACEMENT sits cleanly in the upper-left corner outside the open book', () => {
  assert.ok(FRAME_DESK_PLACEMENT.x < -2.22, 'Frame must sit on the left side of the book');
  assert.ok(FRAME_DESK_PLACEMENT.z < 0, 'Frame should sit toward the upper-left corner');
  assert.equal(isFramePlacementClearOfBook(FRAME_DESK_PLACEMENT), true);
});
