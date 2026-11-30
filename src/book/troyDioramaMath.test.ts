import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_DIMENSIONS } from './bookMath';
import { FRAME_DESK_PLACEMENT } from './photoFrameGeometry';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import {
  ACHAEAN_SHIP_PLACEMENTS,
  EXTENDED_DESK_METRICS,
  TROY_DIORAMA_PLACEMENT,
  evaluateTroyTerrainY,
  generateBattlefieldUnits,
} from './troyDioramaMath';

test('EXTENDED_DESK_METRICS stretches flush to the left room wall while preserving the right edge', () => {
  const leftWallInnerX = -WINDOW_ROOM_BOUNDS.roomHalfWidth + 0.12;
  assert.equal(EXTENDED_DESK_METRICS.deskLeftX, leftWallInnerX);
  assert.equal(EXTENDED_DESK_METRICS.deskRightX, WINDOW_ROOM_BOUNDS.deskWidth * 0.5);
  assert.ok(
    EXTENDED_DESK_METRICS.deskWidth > WINDOW_ROOM_BOUNDS.deskWidth + 2.0,
    'extended desk must span significantly farther left to meet the wall',
  );
  assert.ok(
    Math.abs(
      EXTENDED_DESK_METRICS.deskCenterX -
        EXTENDED_DESK_METRICS.deskWidth * 0.5 -
        leftWallInnerX,
    ) < 1e-6,
    'desk left edge must align flush with the left wall inner face',
  );
});

test('TROY_DIORAMA_PLACEMENT sits cleanly on the extended left desk with zero collision against existing props', () => {
  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;
  const leftX = TROY_DIORAMA_PLACEMENT.centerX - halfW;
  const rightX = TROY_DIORAMA_PLACEMENT.centerX + halfW;
  const backZ = TROY_DIORAMA_PLACEMENT.centerZ - halfD;
  const frontZ = TROY_DIORAMA_PLACEMENT.centerZ + halfD;

  // Fits comfortably inside extended desk surface
  assert.ok(leftX > EXTENDED_DESK_METRICS.deskLeftX + 0.15, 'diorama clears left wall cleanly');
  assert.ok(backZ > EXTENDED_DESK_METRICS.deskBackZ + 0.35, 'diorama clears back wall cleanly');
  assert.ok(frontZ < EXTENDED_DESK_METRICS.deskFrontZ - 0.35, 'diorama clears front desk edge cleanly');

  // Clears open book, photo frame, and gel pen on the right side
  const bookLeftX = -(BOOK_DIMENSIONS.pageWidth + BOOK_DIMENSIONS.coverOverhangX);
  const frameLeftX = FRAME_DESK_PLACEMENT.x - FRAME_DESK_PLACEMENT.footprintRadius;
  const gelPenLeftX = -3.15;
  assert.ok(rightX < bookLeftX - 1.2, 'diorama clears open book completely');
  assert.ok(rightX < frameLeftX - 0.30, 'diorama clears tabletop photo frame cleanly');
  assert.ok(rightX < gelPenLeftX - 0.45, 'diorama clears gel pen cleanly');
});

test('evaluateTroyTerrainY rises to Pergamon citadel hill on the left and slopes into Aegean water on the right', () => {
  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const citadelY = evaluateTroyTerrainY(-halfW * 0.78, -0.35);
  const plainY = evaluateTroyTerrainY(0.0, 0.0);
  const seaY = evaluateTroyTerrainY(halfW * 0.88, 0.35);

  assert.ok(citadelY > plainY + 0.08, 'Pergamon citadel hill must rise cleanly above the battlefield plain');
  assert.ok(plainY > seaY + 0.02, 'battlefield plain must sit above the Aegean coastal water bed');
  assert.ok(seaY < TROY_DIORAMA_PLACEMENT.seaLevelY, 'shoreline cove must dip below sea level');
});

test('generateBattlefieldUnits places both armies, heroes, and ships within diorama bounds', () => {
  const units = generateBattlefieldUnits();
  const trojans = units.filter((u) => u.faction === 'troy');
  const achaeans = units.filter((u) => u.faction === 'achaean');

  assert.ok(trojans.length >= 10, 'Trojan defenders and wall archers present');
  assert.ok(achaeans.length >= 10, 'Achaean advancing phalanx present');

  const hector = units.find((u) => u.id === 'hero-hector');
  const achilles = units.find((u) => u.id === 'hero-achilles');
  assert.ok(hector && achilles, 'Hector and Achilles hero duelists present');
  assert.ok(hector.x < achilles.x, 'Hector defends from Troy side while Achilles advances from beach side');

  const halfW = TROY_DIORAMA_PLACEMENT.width * 0.5;
  const halfD = TROY_DIORAMA_PLACEMENT.depth * 0.5;
  for (const unit of units) {
    assert.ok(Math.abs(unit.x) < halfW - 0.14, `unit ${unit.id} inside X bounds`);
    assert.ok(Math.abs(unit.z) < halfD - 0.14, `unit ${unit.id} inside Z bounds`);
  }

  for (const ship of ACHAEAN_SHIP_PLACEMENTS) {
    assert.ok(ship.x > 0.65 && ship.x < halfW - 0.16, 'Achaean ship sits along right coastal shoreline');
    assert.ok(Math.abs(ship.z) < halfD - 0.25, 'Achaean ship fits inside diorama Z bounds');
  }
});
