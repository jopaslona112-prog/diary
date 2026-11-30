import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_DIMENSIONS,
  clampSpread,
  computeBookCenterShiftX,
  computeBookOpenFactor,
  computeBookStackMetrics,
  computeLeafStackY,
  computeLeafTargetTurn,
  computeResponsiveCameraFrame,
  computeResponsiveFov,
  evaluatePageCurlVertex,
  isPortraitMobileViewport,
  stepMobileReadingPage,
  stepSpring,
} from './bookMath';

test('clampSpread constrains spread index to valid book range', () => {
  assert.equal(clampSpread(-3, 5), 0);
  assert.equal(clampSpread(0, 5), 0);
  assert.equal(clampSpread(2, 5), 2);
  assert.equal(clampSpread(5, 5), 5);
  assert.equal(clampSpread(9, 5), 5);
});

test('computeLeafTargetTurn splits leaves cleanly at currentSpread', () => {
  assert.equal(computeLeafTargetTurn(0, 2), 1);
  assert.equal(computeLeafTargetTurn(1, 2), 1);
  assert.equal(computeLeafTargetTurn(2, 2), 0);
  assert.equal(computeLeafTargetTurn(3, 2), 0);
  assert.equal(computeLeafTargetTurn(4, 2), 0);
});

test('computeBookCenterShiftX centers closed front, open spread, and closed back', () => {
  const w = 2.2;
  assert.equal(computeBookCenterShiftX(0, 0, w), -1.1);
  assert.equal(computeBookCenterShiftX(1, 0, w), 0);
  assert.equal(computeBookCenterShiftX(1, 1, w), 1.1);
});

test('computeBookOpenFactor returns 0 when closed front or back and 1 when open', () => {
  assert.equal(computeBookOpenFactor(0, 0), 0);
  assert.equal(computeBookOpenFactor(0.12, 0), 0);
  assert.equal(computeBookOpenFactor(1, 1), 0);
  assert.equal(computeBookOpenFactor(1, 0.88), 0);
  assert.equal(computeBookOpenFactor(1, 0), 1);
  const halfOpen = computeBookOpenFactor(0.5, 0);
  assert.ok(halfOpen > 0 && halfOpen < 1);
});

test('computeLeafStackY guarantees monotonic non-intersecting order on both stacks', () => {
  const totalLeaves = 5;
  for (let i = 0; i < totalLeaves - 1; i++) {
    const upper = computeLeafStackY(i, 0, totalLeaves);
    const lower = computeLeafStackY(i + 1, 0, totalLeaves);
    assert.ok(upper > lower, `Right stack leaf ${i} (${upper}) should sit above leaf ${i + 1} (${lower})`);
  }
  for (let i = 0; i < totalLeaves - 1; i++) {
    const lower = computeLeafStackY(i, 1, totalLeaves);
    const upper = computeLeafStackY(i + 1, 1, totalLeaves);
    assert.ok(upper > lower, `Left stack leaf ${i + 1} (${upper}) should sit above leaf ${i} (${lower})`);
  }
  const midLift = computeLeafStackY(2, 0.5, totalLeaves);
  const restRight = computeLeafStackY(2, 0, totalLeaves);
  const restLeft = computeLeafStackY(2, 1, totalLeaves);
  assert.ok(midLift > Math.max(restRight, restLeft));
});

test('closed front and closed back books strictly contain every paper leaf vertex inside cover boards', () => {
  const { pageWidth, pageHeight, coverOverhangX, coverOverhangZ, paperHalfThickness } = BOOK_DIMENSIONS;
  const coverW = pageWidth + coverOverhangX;
  const coverHalfH = (pageHeight + coverOverhangZ * 2) * 0.5;

  for (const totalLeaves of [5, 8, 14]) {
    const m = computeBookStackMetrics(totalLeaves);

    // 1. Closed front (spread = 0: all leaves at turn = 0, openFactor = 0)
    const frontOpen = computeBookOpenFactor(0, 0);
    assert.equal(frontOpen, 0);

    for (let leafIndex = 1; leafIndex < totalLeaves - 1; leafIndex++) {
      const stackY = computeLeafStackY(leafIndex, 0, totalLeaves);
      for (const u of [0, 0.25, 0.35, 0.5, 0.75, 1]) {
        for (const v of [0, 0.5, 1]) {
          const pt = evaluatePageCurlVertex(u, v, 0, pageWidth, pageHeight, false, 1, frontOpen);
          const yTop = stackY + pt.y + paperHalfThickness;
          const yBot = stackY + pt.y - paperHalfThickness;
          assert.ok(
            yTop < m.topCoverBottomY,
            `Closed front leaf ${leafIndex} (u=${u}) yTop=${yTop} must stay strictly below front cover bottom ${m.topCoverBottomY}`,
          );
          assert.ok(
            yBot > m.bottomCoverTopY,
            `Closed front leaf ${leafIndex} (u=${u}) yBot=${yBot} must stay strictly above back cover top ${m.bottomCoverTopY}`,
          );
          assert.ok(pt.x >= -1e-6 && pt.x < coverW, `Closed front x=${pt.x} must stay inside cover width ${coverW}`);
          assert.ok(Math.abs(pt.z) < coverHalfH, `Closed front z=${pt.z} must stay inside cover height`);
        }
      }
    }

    // 2. Closed back (spread = totalLeaves: all leaves at turn = 1, openFactor = 0)
    const backOpen = computeBookOpenFactor(1, 1);
    assert.equal(backOpen, 0);

    for (let leafIndex = 1; leafIndex < totalLeaves - 1; leafIndex++) {
      const stackY = computeLeafStackY(leafIndex, 1, totalLeaves);
      for (const u of [0, 0.25, 0.35, 0.5, 0.75, 1]) {
        for (const v of [0, 0.5, 1]) {
          const pt = evaluatePageCurlVertex(u, v, 1, pageWidth, pageHeight, false, 1, backOpen);
          const yTop = stackY + pt.y + paperHalfThickness;
          const yBot = stackY + pt.y - paperHalfThickness;
          assert.ok(
            yTop < m.topCoverBottomY,
            `Closed back leaf ${leafIndex} (u=${u}) yTop=${yTop} must stay strictly below back cover bottom ${m.topCoverBottomY}`,
          );
          assert.ok(
            yBot > m.bottomCoverTopY,
            `Closed back leaf ${leafIndex} (u=${u}) yBot=${yBot} must stay strictly above front cover top ${m.bottomCoverTopY}`,
          );
          assert.ok(pt.x <= 1e-6 && pt.x > -coverW, `Closed back x=${pt.x} must stay inside cover width -${coverW}`);
          assert.ok(Math.abs(pt.z) < coverHalfH, `Closed back z=${pt.z} must stay inside cover height`);
        }
      }
    }
  }
});

test('evaluatePageCurlVertex anchors spine at u=0 and turns cleanly from +X to -X', () => {
  const w = BOOK_DIMENSIONS.pageWidth;
  const h = BOOK_DIMENSIONS.pageHeight;

  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const spine = evaluatePageCurlVertex(0, 0.5, t, w, h, false, 0, 1);
    assert.ok(Math.abs(spine.x) < 1e-6);
    assert.ok(Math.abs(spine.y) < 1e-6);
  }

  const rightEdge = evaluatePageCurlVertex(1, 0.5, 0, w, h, false, 0, 1);
  assert.ok(rightEdge.x > w * 0.95);
  assert.ok(rightEdge.ny > 0.9);

  const midEdge = evaluatePageCurlVertex(1, 0.5, 0.5, w, h, false, 0, 1);
  assert.ok(midEdge.y > w * 0.7);

  const leftEdge = evaluatePageCurlVertex(1, 0.5, 1, w, h, false, 0, 1);
  assert.ok(leftEdge.x < -w * 0.95);
  assert.ok(leftEdge.ny < -0.9);
});

test('stepSpring converges smoothly to target within hinge bounds [0, 1]', () => {
  let value = 0;
  let velocity = 0;
  let settled = false;

  for (let i = 0; i < 180; i++) {
    const res = stepSpring(value, 1, velocity, 28, 9.5, 1 / 60);
    value = res.value;
    velocity = res.velocity;
    settled = res.settled;
    assert.ok(value >= 0 && value <= 1);
    if (settled) break;
  }

  assert.equal(settled, true);
  assert.equal(value, 1);
  assert.equal(velocity, 0);
});

test('computeResponsiveCameraFrame preserves desktop presets and pulls back smoothly on portrait mobile', () => {
  const desktopPos: [number, number, number] = [-0.08, 5.25, 4.72];
  const desktopTarget: [number, number, number] = [-0.08, 0.16, -0.02];

  const desktop = computeResponsiveCameraFrame('studio', desktopPos, desktopTarget, 1440 / 900);
  assert.deepEqual(desktop.pos, desktopPos);
  assert.deepEqual(desktop.target, desktopTarget);
  assert.equal(desktop.fov, 36);

  const mobile = computeResponsiveCameraFrame('studio', desktopPos, desktopTarget, 390 / 844);
  const desktopDist = Math.hypot(
    desktop.pos[0] - desktop.target[0],
    desktop.pos[1] - desktop.target[1],
    desktop.pos[2] - desktop.target[2],
  );
  const mobileDist = Math.hypot(
    mobile.pos[0] - mobile.target[0],
    mobile.pos[1] - mobile.target[1],
    mobile.pos[2] - mobile.target[2],
  );
  assert.ok(mobileDist > desktopDist * 1.5, 'Mobile studio view must pull back to frame full open book');
  assert.ok(mobileDist < 15.5, 'Mobile studio view must remain within OrbitControls maxDistance');
  assert.ok(mobile.fov > 36 && mobile.fov <= 54);
  assert.equal(computeResponsiveFov(1.6), 36);
});

test('computeResponsiveCameraFrame frames a single readable page closely on portrait mobile', () => {
  const dummyPos: [number, number, number] = [0, 5.45, 0.45];
  const dummyTarget: [number, number, number] = [0, 0.1, 0.04];

  const left = computeResponsiveCameraFrame('reading-left', dummyPos, dummyTarget, 390 / 844, false);
  const right = computeResponsiveCameraFrame('reading-right', dummyPos, dummyTarget, 390 / 844, false);
  const closed = computeResponsiveCameraFrame('reading-left', dummyPos, dummyTarget, 390 / 844, true);

  assert.ok(left.target[0] < -0.9, 'reading-left must center on the left page');
  assert.ok(right.target[0] > 0.9, 'reading-right must center on the right page');
  assert.equal(closed.target[0], 0, 'closed cover must center at x = 0');

  const singleDist = Math.hypot(
    left.pos[0] - left.target[0],
    left.pos[1] - left.target[1],
    left.pos[2] - left.target[2],
  );
  assert.ok(singleDist > 4.5 && singleDist < 7.2, `Expected tight single-page portrait distance, got ${singleDist}`);
  assert.equal(isPortraitMobileViewport(390, 844), true);
  assert.equal(isPortraitMobileViewport(1440, 900), false);
});

test('stepMobileReadingPage walks Left -> Right -> Next Spread Left cleanly', () => {
  assert.deepEqual(stepMobileReadingPage(0, 6, 'reading-left', 'next'), { spread: 1, preset: 'reading-left' });
  assert.deepEqual(stepMobileReadingPage(2, 6, 'reading-left', 'next'), { spread: 2, preset: 'reading-right' });
  assert.deepEqual(stepMobileReadingPage(2, 6, 'reading-right', 'next'), { spread: 3, preset: 'reading-left' });
  assert.deepEqual(stepMobileReadingPage(3, 6, 'reading-left', 'prev'), { spread: 2, preset: 'reading-right' });
  assert.deepEqual(stepMobileReadingPage(2, 6, 'reading-right', 'prev'), { spread: 2, preset: 'reading-left' });
  assert.deepEqual(stepMobileReadingPage(1, 6, 'reading-left', 'prev'), { spread: 0, preset: 'reading-left' });
  assert.deepEqual(stepMobileReadingPage(6, 6, 'reading-left', 'prev'), { spread: 5, preset: 'reading-right' });
  assert.deepEqual(stepMobileReadingPage(2, 6, 'studio', 'next'), { spread: 3, preset: 'studio' });
});

