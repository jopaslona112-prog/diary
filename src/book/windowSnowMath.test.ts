import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXTERIOR_LEDGE_LAYOUT,
  evaluateUnderWindowSnowBankY,
  evaluateWindowFrostMask,
  evaluateWindowSnowHeight,
  projectInteriorWindowSightlineY,
} from './windowSnowMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('evaluateWindowSnowHeight produces lush corner drifts and bounded non-negative heights', () => {
  const leftCorner = evaluateWindowSnowHeight(0.06, 0.25);
  const centerMid = evaluateWindowSnowHeight(0.5, 0.25);
  const rightCorner = evaluateWindowSnowHeight(0.94, 0.25);

  assert.ok(leftCorner > centerMid, 'left corner snowdrift should rise higher than center');
  assert.ok(rightCorner > centerMid, 'right corner snowdrift should rise higher than center');

  for (let i = 0; i <= 20; i++) {
    for (let j = 0; j <= 10; j++) {
      const h = evaluateWindowSnowHeight(i / 20, j / 10);
      assert.ok(h >= 0.06, `snow height ${h} must remain above exterior sill base`);
      assert.ok(
        h <= EXTERIOR_LEDGE_LAYOUT.snowMaxCrest + 0.06,
        `snow height ${h} must stay below upper panoramic window view`,
      );
    }
  }
});

test('exterior snow pillow and under-window snowbank occlude downward interior sightlines', () => {
  const { windowBottomY, windowGlassZ, exteriorDiorama } = WINDOW_ROOM_BOUNDS;
  const sashTopY = windowBottomY + 0.08;
  const sashZ = windowGlassZ + 0.045;

  // Standard studio overview camera looking down across the windowsill
  const outerLedgeZ = windowGlassZ - EXTERIOR_LEDGE_LAYOUT.ledgeDepth;
  const rayYAtOuterLedge = projectInteriorWindowSightlineY(4.02, 5.42, sashTopY, sashZ, outerLedgeZ);

  // Top of sculpted snow pillow right outside glass rises visibly above lower sash
  const snowTopAtGlass = windowBottomY - 0.02 + evaluateWindowSnowHeight(0.5, 0.15);
  assert.ok(
    snowTopAtGlass > sashTopY + 0.10,
    'snow pillow right outside glass should rise visibly above the lower wooden sash',
  );

  // Under-window snowbank must stay strictly below the snow pillow crest across the entire span
  // so the two snow layers never intersect or poke a colored sliver through each other
  for (let i = 0; i <= 20; i++) {
    const u = i / 20;
    const pillowCrestY = windowBottomY - 0.02 + evaluateWindowSnowHeight(u, 0.35);
    const bankShoulderY = evaluateUnderWindowSnowBankY(
      u,
      0.06,
      EXTERIOR_LEDGE_LAYOUT.lowerBankTopY,
      exteriorDiorama.groundY,
    );
    assert.ok(
      bankShoulderY < pillowCrestY - 0.12,
      `under-window snowbank (${bankShoulderY}) must sit cleanly below snow pillow (${pillowCrestY}) at u=${u}`,
    );
  }

  const bankTopY = evaluateUnderWindowSnowBankY(
    0.5,
    0.05,
    EXTERIOR_LEDGE_LAYOUT.lowerBankTopY,
    exteriorDiorama.groundY,
  );
  assert.ok(
    bankTopY > rayYAtOuterLedge - 0.55,
    'under-window snowbank shoulder should sit cleanly beneath the drip sill to mask lower courtyard gaps',
  );
});

test('evaluateUnderWindowSnowBankY transitions smoothly from sill shoulder to courtyard ground', () => {
  const topY = EXTERIOR_LEDGE_LAYOUT.lowerBankTopY;
  const groundY = WINDOW_ROOM_BOUNDS.exteriorDiorama.groundY;

  const nearY = evaluateUnderWindowSnowBankY(0.5, 0.0, topY, groundY);
  const midY = evaluateUnderWindowSnowBankY(0.5, 0.5, topY, groundY);
  const farY = evaluateUnderWindowSnowBankY(0.5, 1.0, topY, groundY);

  assert.ok(nearY > midY && midY > farY, 'snowbank should slope smoothly downward toward courtyard');
  assert.ok(Math.abs(farY - groundY) < 0.35, 'far edge should blend seamlessly into courtyard snow');
});

test('evaluateWindowFrostMask keeps the central viewing pane crystal clear', () => {
  // Center viewing zone must remain unobstructed for the winter vista & falling snow
  for (const u of [0.25, 0.5, 0.75]) {
    for (const v of [0.2, 0.45, 0.65]) {
      const frost = evaluateWindowFrostMask(u, v);
      assert.ok(frost < 0.02, `expected crystal-clear center at (${u},${v}), got ${frost}`);
    }
  }

  // Corners and bottom edge should have graceful winter frost
  assert.ok(evaluateWindowFrostMask(0.02, 0.98) > 0.7, 'bottom-left corner should show rich frost');
  assert.ok(evaluateWindowFrostMask(0.98, 0.98) > 0.7, 'bottom-right corner should show rich frost');
  assert.ok(evaluateWindowFrostMask(0.5, 0.96) > 0.45, 'bottom rim should show snow-chilled frost');
});
