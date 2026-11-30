import test from 'node:test';
import assert from 'node:assert/strict';
import { BOOK_DIMENSIONS } from './bookMath';
import { FRAME_DESK_PLACEMENT } from './photoFrameGeometry';
import { PLUSH_DESK_PLACEMENT } from './plushGeometry';
import { createSnowField, stepSnowField, WINDOW_ROOM_BOUNDS } from './snowMath';

test('WINDOW_ROOM_BOUNDS clears the open book, photo frame, and plush figurine behind the desk', () => {
  const bookBackZ = -(BOOK_DIMENSIONS.pageHeight * 0.5 + BOOK_DIMENSIONS.coverOverhangZ);
  assert.ok(
    WINDOW_ROOM_BOUNDS.deskBackZ < bookBackZ - 0.35,
    'Window wall desk edge must sit cleanly behind the open book',
  );
  assert.ok(
    WINDOW_ROOM_BOUNDS.deskBackZ < FRAME_DESK_PLACEMENT.z - FRAME_DESK_PLACEMENT.footprintRadius,
    'Window wall must sit behind the tabletop photo frame footprint',
  );
  assert.ok(
    WINDOW_ROOM_BOUNDS.deskBackZ < PLUSH_DESK_PLACEMENT.z - PLUSH_DESK_PLACEMENT.footprintRadius,
    'Window wall must sit behind the seated plush figurine',
  );
  assert.ok(
    WINDOW_ROOM_BOUNDS.snowBounds.zMax < WINDOW_ROOM_BOUNDS.windowGlassZ - 0.1,
    'Falling snow volume must remain strictly outside the window glass',
  );
  const { leftWallMural, windowLeftX, windowRightX, roomHalfWidth, snowBounds } = WINDOW_ROOM_BOUNDS;
  assert.ok(windowRightX - windowLeftX >= 6.0, 'Panoramic window must be wide and expansive');
  // The painted black star inside the mural spans ~14%..84% of the plane width
  const paintedStarRightX = leftWallMural.centerX + leftWallMural.width * 0.34;
  assert.ok(
    paintedStarRightX < windowLeftX - 0.35,
    'Left wall fox mural must sit cleanly to the left of the panoramic window opening',
  );
  assert.ok(
    leftWallMural.centerX - leftWallMural.width * 0.5 > -roomHalfWidth + 0.5,
    'Left wall fox mural must sit well inside the room boundary',
  );
  assert.ok(
    snowBounds.xMin < windowLeftX && snowBounds.xMax > windowRightX,
    'Falling snow horizontal bounds must span the entire panoramic window width',
  );
});

test('createSnowField initializes deterministic finite snowflakes strictly within outdoor bounds', () => {
  const fieldA = createSnowField(120);
  const fieldB = createSnowField(120);
  assert.deepEqual(fieldA.positions, fieldB.positions);

  const { xMin, xMax, yMin, yMax, zMin, zMax } = fieldA.bounds;
  for (let i = 0; i < fieldA.count; i++) {
    const x = fieldA.positions[i * 3];
    const y = fieldA.positions[i * 3 + 1];
    const z = fieldA.positions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && x >= xMin && x <= xMax);
    assert.ok(Number.isFinite(y) && y >= yMin && y <= yMax);
    assert.ok(Number.isFinite(z) && z >= zMin && z <= zMax);
    assert.ok(z < WINDOW_ROOM_BOUNDS.windowGlassZ);
  }
});

test('stepSnowField advances snowflakes smoothly downward and wraps cleanly inside bounds', () => {
  const field = createSnowField(64);
  const initialY0 = field.positions[1];

  let elapsed = 0;
  for (let step = 0; step < 240; step++) {
    elapsed += 0.05;
    stepSnowField(field, 0.05, elapsed);
  }

  assert.notEqual(field.positions[1], initialY0);

  const { xMin, xMax, yMin, yMax, zMin, zMax } = field.bounds;
  for (let i = 0; i < field.count; i++) {
    const x = field.positions[i * 3];
    const y = field.positions[i * 3 + 1];
    const z = field.positions[i * 3 + 2];
    assert.ok(Number.isFinite(x) && x >= xMin && x <= xMax);
    assert.ok(Number.isFinite(y) && y >= yMin && y <= yMax);
    assert.ok(Number.isFinite(z) && z >= zMin && z <= zMax);
  }
});

test('exterior courtyard diorama encloses extreme up, down, left, and right window sight rays with zero gaps', () => {
  const { windowLeftX, windowRightX, windowBottomY, windowTopY, windowGlassZ, exteriorDiorama } =
    WINDOW_ROOM_BOUNDS;
  const windowCenterX = (windowLeftX + windowRightX) * 0.5;
  const { groundY, groundNearZ, groundFarZ, groundWidth, skyDomeRadius } = exteriorDiorama;

  // Ground plane starts cleanly under the exterior wall and covers steep downward rays from max camera height (7.8)
  assert.ok(groundNearZ >= windowGlassZ - 0.1, '3D snow ground must extend beneath the window wall');
  const steepDownSlope = (windowBottomY - 7.8) / (windowGlassZ - -1.5);
  const hitZ = windowGlassZ + (groundY - windowBottomY) / steepDownSlope;
  assert.ok(
    hitZ <= groundNearZ && hitZ >= groundFarZ,
    `Steep downward ray hitZ (${hitZ}) must land inside 3D courtyard ground [${groundFarZ}, ${groundNearZ}]`,
  );

  // Horizontal width and sky dome radius must comfortably cover extreme side & upward camera gazes
  assert.ok(groundWidth >= 36, '3D courtyard ground must span wide enough for extreme side orbiting');
  const skyDomeLeft = windowCenterX - skyDomeRadius;
  const skyDomeRight = windowCenterX + skyDomeRadius;
  assert.ok(skyDomeLeft < windowLeftX - 15 && skyDomeRight > windowRightX + 15);
  assert.ok(windowTopY < 1.2 + skyDomeRadius - 15, 'Sky dome must extend high above top window edge');
});

