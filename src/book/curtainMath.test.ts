import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCurtainPanelMetrics,
  CURTAIN_LAYOUT,
  evaluateCurtainVertex,
  RIGHT_CURTAIN_LAYOUT,
  stepCurtainSpring,
} from './curtainMath';
import { RIGHT_WINDOW_BOUNDS } from './rightWindowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('computeCurtainPanelMetrics leaves panoramic window open at 0 and seals center cleanly at 1', () => {
  const { windowLeftX, windowRightX } = WINDOW_ROOM_BOUNDS;
  const windowW = windowRightX - windowLeftX;

  const openLeft = computeCurtainPanelMetrics(-1, 0, windowLeftX, windowRightX);
  const openRight = computeCurtainPanelMetrics(1, 0, windowLeftX, windowRightX);
  const openGap = openRight.innerEdgeX - openLeft.innerEdgeX;
  assert.ok(openGap > windowW * 0.85, `Expected wide open panoramic gap, got ${openGap}`);

  const closedLeft = computeCurtainPanelMetrics(-1, 1, windowLeftX, windowRightX);
  const closedRight = computeCurtainPanelMetrics(1, 1, windowLeftX, windowRightX);
  assert.ok(
    closedLeft.innerEdgeX > closedRight.innerEdgeX,
    'Closed left and right drapes must slightly overlap at window center with zero light gap',
  );
  assert.equal(closedLeft.tiebackPinch, 0);
  assert.equal(closedRight.tiebackPinch, 0);
});

test('curtain pleat geometry clears protruding wooden windowsill with zero clipping', () => {
  const { windowLeftX, windowRightX } = WINDOW_ROOM_BOUNDS;
  for (const closeFactor of [0, 0.5, 1]) {
    for (const side of [-1, 1] as const) {
      const metrics = computeCurtainPanelMetrics(side, closeFactor, windowLeftX, windowRightX);
      for (let iu = 0; iu <= 10; iu++) {
        for (let iv = 0; iv <= 8; iv++) {
          const vtx = evaluateCurtainVertex(iu / 10, iv / 8, metrics, 4.0, 0);
          assert.ok(Number.isFinite(vtx.x) && Number.isFinite(vtx.y) && Number.isFinite(vtx.z));
          const worldZ = CURTAIN_LAYOUT.drapeZ + vtx.z;
          assert.ok(
            worldZ > CURTAIN_LAYOUT.sillFrontLipZ + 0.04,
            `Curtain vertex worldZ (${worldZ}) must stay cleanly in front of sill lip (${CURTAIN_LAYOUT.sillFrontLipZ})`,
          );
        }
      }
    }
  }
});

test('curtain brass rings span panel width monotonically and spring converges smoothly', () => {
  const { windowLeftX, windowRightX } = WINDOW_ROOM_BOUNDS;
  const leftClosed = computeCurtainPanelMetrics(-1, 1, windowLeftX, windowRightX);
  assert.equal(leftClosed.ringXs.length, CURTAIN_LAYOUT.ringCount);
  for (let i = 1; i < leftClosed.ringXs.length; i++) {
    assert.ok(leftClosed.ringXs[i] > leftClosed.ringXs[i - 1]);
  }

  let val = 0;
  let vel = 0;
  let settled = false;
  for (let step = 0; step < 180; step++) {
    const next = stepCurtainSpring(val, 1, vel, 1 / 60);
    val = next.value;
    vel = next.velocity;
    settled = next.settled;
    assert.ok(val >= 0 && val <= 1);
  }
  assert.equal(settled, true);
  assert.equal(val, 1);
});

test('right-window curtains frame courtyard cleanly when open, seal when closed, and clear sill & back wall', () => {
  const halfW = RIGHT_WINDOW_BOUNDS.width * 0.5;
  const localLeftX = -halfW;
  const localRightX = halfW;

  const openLeft = computeCurtainPanelMetrics(-1, 0, localLeftX, localRightX, RIGHT_CURTAIN_LAYOUT);
  const openRight = computeCurtainPanelMetrics(1, 0, localLeftX, localRightX, RIGHT_CURTAIN_LAYOUT);
  const openGap = openRight.innerEdgeX - openLeft.innerEdgeX;
  assert.ok(
    openGap > RIGHT_WINDOW_BOUNDS.width * 0.85,
    `Expected unobstructed open right-window gap > 85%, got ${openGap / RIGHT_WINDOW_BOUNDS.width}`,
  );

  // Rod + finial orb on the back-wall side must not collide with the back interior wall (z = wallFrontZ)
  const rodLeftLocalX = localLeftX - RIGHT_CURTAIN_LAYOUT.leftOuterMargin - 0.14;
  const finialTipWorldZ = RIGHT_WINDOW_BOUNDS.centerZ + (rodLeftLocalX - 0.075 - 0.056);
  assert.ok(
    finialTipWorldZ > WINDOW_ROOM_BOUNDS.wallFrontZ + 0.18,
    `Right-window back finial tip (${finialTipWorldZ}) must clear back wall (${WINDOW_ROOM_BOUNDS.wallFrontZ})`,
  );

  // Closed drapes overlap cleanly at center
  const closedLeft = computeCurtainPanelMetrics(-1, 1, localLeftX, localRightX, RIGHT_CURTAIN_LAYOUT);
  const closedRight = computeCurtainPanelMetrics(1, 1, localLeftX, localRightX, RIGHT_CURTAIN_LAYOUT);
  assert.ok(closedLeft.innerEdgeX > closedRight.innerEdgeX, 'Closed right-window drapes must overlap at center');

  // Every pleat vertex clears the protruding wooden sill bullnose across open, mid, and closed states
  for (const closeFactor of [0, 0.5, 1]) {
    for (const side of [-1, 1] as const) {
      const metrics = computeCurtainPanelMetrics(side, closeFactor, localLeftX, localRightX, RIGHT_CURTAIN_LAYOUT);
      for (let iu = 0; iu <= 10; iu++) {
        for (let iv = 0; iv <= 8; iv++) {
          const vtx = evaluateCurtainVertex(iu / 10, iv / 8, metrics, 4.06, 0);
          const localZ = RIGHT_CURTAIN_LAYOUT.localDrapeZ + vtx.z;
          assert.ok(
            localZ > RIGHT_CURTAIN_LAYOUT.localSillBullnoseZ + 0.025,
            `Right curtain vertex localZ (${localZ}) must clear sill bullnose (${RIGHT_CURTAIN_LAYOUT.localSillBullnoseZ})`,
          );
        }
      }
    }
  }
});
