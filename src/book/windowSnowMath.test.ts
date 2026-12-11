import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BUILDING_EXTERIOR_CORNER,
  EXTERIOR_LEDGE_LAYOUT,
  computeCourtyardGroundBounds,
  evaluateCornerSafeSnowBankY,
  evaluateCourtyardGroundOffsetY,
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

test('evaluateCornerSafeSnowBankY wraps tightly around the building corner without floating flaps or road overlap', () => {
  const topY = EXTERIOR_LEDGE_LAYOUT.lowerBankTopY;
  const groundY = WINDOW_ROOM_BOUNDS.exteriorDiorama.groundY;

  // Window 1 bank directly beneath back window stays elevated beneath the sill
  const backWindowUnderSill = evaluateCornerSafeSnowBankY(2.0, -2.62, 'back-window', 0.5, 0.0, topY, groundY);
  assert.ok(backWindowUnderSill > topY - 0.15, 'back window snowbank should remain snug under sill');

  // Window 1 bank wrapping past exterior corner settles cleanly to groundY BEFORE the corner road (X=9.42, Z=-3.35)
  const backAtCornerRoad = evaluateCornerSafeSnowBankY(9.42, -3.35, 'back-window', 0.98, 0.2, topY, groundY);
  assert.ok(
    backAtCornerRoad <= groundY + 0.02,
    `back snowbank at corner road (9.42, -3.35) must sit flush at groundY (${groundY}), got ${backAtCornerRoad}`,
  );

  // Window 2 bank at corner line (Z = -2.62) must descend smoothly to groundY as X moves into open yard
  const rightAtCornerWall = evaluateCornerSafeSnowBankY(7.78, -2.62, 'right-window', 0.0, 0.0, -0.14, groundY);
  const rightMidCorner = evaluateCornerSafeSnowBankY(8.60, -2.62, 'right-window', 0.0, 0.11, -0.14, groundY);
  const rightFarCorner = evaluateCornerSafeSnowBankY(9.60, -2.62, 'right-window', 0.0, 0.25, -0.14, groundY);
  assert.ok(rightAtCornerWall > rightMidCorner && rightMidCorner > rightFarCorner);
  assert.ok(
    rightFarCorner <= groundY + 0.02,
    `right snowbank at corner far edge should sit flush at groundY (${groundY}), got ${rightFarCorner}`,
  );

  // Even if queried behind the corner (Z = -4.6), right snowbank must sit flush at groundY and NEVER float
  const rightBehindCorner = evaluateCornerSafeSnowBankY(8.2, -4.6, 'right-window', 0.0, 0.06, -0.14, groundY);
  assert.ok(
    rightBehindCorner <= groundY + 0.02,
    `right snowbank behind corner must sit flush at groundY (${groundY}), got ${rightBehindCorner}`,
  );

  // Along the shared corner seam (Z = -2.62), both snowbanks share continuous world-space waves
  for (const x of [7.8, 8.2, 8.7, 9.2, 9.5]) {
    const backY = evaluateCornerSafeSnowBankY(x, -2.62, 'back-window', 0.85, 0.0, topY, groundY);
    const rightY = evaluateCornerSafeSnowBankY(x, -2.62, 'right-window', 0.0, (x - 7.78) / 7.17, topY, groundY);
    assert.ok(
      Math.abs(backY - rightY) < 0.03,
      `back (${backY}) and right (${rightY}) snowbanks must meet seamlessly at corner X=${x}`,
    );
  }
});

test('computeCourtyardGroundBounds and offset keep back courtyard floor strictly behind building corner in unified panorama mode', () => {
  const { exteriorDiorama, windowLeftX, windowRightX } = WINDOW_ROOM_BOUNDS;
  const centerX = (windowLeftX + windowRightX) * 0.5;
  const bounds = computeCourtyardGroundBounds(
    centerX,
    exteriorDiorama.groundWidth,
    exteriorDiorama.groundNearZ,
    exteriorDiorama.groundFarZ,
    true,
  );

  assert.ok(
    bounds.maxX < BUILDING_EXTERIOR_CORNER.x,
    `courtyardGround maxX (${bounds.maxX}) must stay strictly behind building corner X=${BUILDING_EXTERIOR_CORNER.x}`,
  );
  assert.ok(
    bounds.nearZ <= BUILDING_EXTERIOR_CORNER.backWallNearZ,
    `courtyardGround nearZ (${bounds.nearZ}) must stay behind back wall plane`,
  );

  const cornerEdgeOffset = evaluateCourtyardGroundOffsetY(bounds.maxX, bounds.maxX - centerX, 0, true);
  assert.ok(
    cornerEdgeOffset < -1.5,
    `courtyardGround must tuck deeply below panorama at corner edge, got ${cornerEdgeOffset}`,
  );
});
