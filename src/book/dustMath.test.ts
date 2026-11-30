import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLampBeamFactor,
  createDustField,
  DUST_ROOM_BOUNDS,
  LAMP_LIGHT_BEAM,
  stepDustField,
} from './dustMath';
import { WINDOW_ROOM_BOUNDS } from './snowMath';

test('dust room bounds stay strictly inside the study room in front of the wall and above the desk', () => {
  assert.ok(
    DUST_ROOM_BOUNDS.zMin > WINDOW_ROOM_BOUNDS.wallFrontZ + 0.1,
    'dust motes must stay strictly inside the room in front of the window wall',
  );
  assert.ok(DUST_ROOM_BOUNDS.yMin > 0.1, 'dust motes must stay above the walnut desk surface');
  assert.ok(
    Math.abs(DUST_ROOM_BOUNDS.xMin) < WINDOW_ROOM_BOUNDS.roomHalfWidth &&
      Math.abs(DUST_ROOM_BOUNDS.xMax) < WINDOW_ROOM_BOUNDS.roomHalfWidth,
    'dust motes must stay inside the side walls of the room',
  );
});

test('createDustField produces deterministic, finite particles across depth layers and both visual classes', () => {
  const fieldA = createDustField(180, DUST_ROOM_BOUNDS, 4242);
  const fieldB = createDustField(180, DUST_ROOM_BOUNDS, 4242);

  assert.equal(fieldA.count, 180);
  assert.deepEqual(Array.from(fieldA.positions), Array.from(fieldB.positions));

  let fineCount = 0;
  let bokehCount = 0;
  let nearFrontCount = 0;
  let midCount = 0;
  let backCount = 0;

  for (let i = 0; i < fieldA.count; i++) {
    const x = fieldA.positions[i * 3];
    const y = fieldA.positions[i * 3 + 1];
    const z = fieldA.positions[i * 3 + 2];

    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(x >= DUST_ROOM_BOUNDS.xMin && x <= DUST_ROOM_BOUNDS.xMax);
    assert.ok(y >= DUST_ROOM_BOUNDS.yMin && y <= DUST_ROOM_BOUNDS.yMax);
    assert.ok(z >= DUST_ROOM_BOUNDS.zMin && z <= DUST_ROOM_BOUNDS.zMax);
    assert.ok(fieldA.sizes[i] > 0);

    if (fieldA.kinds[i] < 0.5) fineCount++;
    else bokehCount++;

    if (z > 1.5) nearFrontCount++;
    else if (z > -0.4) midCount++;
    else backCount++;
  }

  assert.ok(fineCount > 50, `expected plenty of fine dust specks, got ${fineCount}`);
  assert.ok(bokehCount > 30, `expected soft light bokeh orbs, got ${bokehCount}`);
  assert.ok(
    nearFrontCount > 15 && midCount > 30 && backCount > 30,
    `expected depth stratification across foreground/mid/back (${nearFrontCount}/${midCount}/${backCount})`,
  );
});

test('stepDustField moves motes gently and keeps every particle inside indoor room bounds over long runs', () => {
  const field = createDustField(140, DUST_ROOM_BOUNDS, 9981);
  const initialPositions = new Float32Array(field.positions);

  let elapsed = 0;
  for (let step = 0; step < 300; step++) {
    const dt = 0.1;
    elapsed += dt;
    stepDustField(field, dt, elapsed);
  }

  let totalDisplacement = 0;
  for (let i = 0; i < field.count; i++) {
    const x = field.positions[i * 3];
    const y = field.positions[i * 3 + 1];
    const z = field.positions[i * 3 + 2];

    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z));
    assert.ok(x >= DUST_ROOM_BOUNDS.xMin && x <= DUST_ROOM_BOUNDS.xMax);
    assert.ok(y >= DUST_ROOM_BOUNDS.yMin && y <= DUST_ROOM_BOUNDS.yMax);
    assert.ok(z >= DUST_ROOM_BOUNDS.zMin && z <= DUST_ROOM_BOUNDS.zMax);

    totalDisplacement += Math.hypot(
      x - initialPositions[i * 3],
      y - initialPositions[i * 3 + 1],
      z - initialPositions[i * 3 + 2],
    );
  }

  const avgDisplacement = totalDisplacement / field.count;
  assert.ok(avgDisplacement > 0.15, `expected motes to drift smoothly, got avg ${avgDisplacement}`);
});

test('computeLampBeamFactor illuminates particles inside the warm lamp cone stronger than dark corners', () => {
  const midBeamX = (LAMP_LIGHT_BEAM.origin.x + LAMP_LIGHT_BEAM.target.x) * 0.5;
  const midBeamY = (LAMP_LIGHT_BEAM.origin.y + LAMP_LIGHT_BEAM.target.y) * 0.5;
  const midBeamZ = (LAMP_LIGHT_BEAM.origin.z + LAMP_LIGHT_BEAM.target.z) * 0.5;

  const inLampBeam = computeLampBeamFactor(midBeamX, midBeamY, midBeamZ);
  const nearCandle = computeLampBeamFactor(
    LAMP_LIGHT_BEAM.candleLeft.x,
    LAMP_LIGHT_BEAM.candleLeft.y + 0.2,
    LAMP_LIGHT_BEAM.candleLeft.z,
  );
  const darkFarCorner = computeLampBeamFactor(-4.6, 3.9, 3.9);

  assert.ok(inLampBeam > 0.65, `expected bright lamp-beam illumination, got ${inLampBeam}`);
  assert.ok(nearCandle > 0.45, `expected warm candlelight illumination, got ${nearCandle}`);
  assert.ok(
    inLampBeam > darkFarCorner + 0.4,
    `lamp beam (${inLampBeam}) should clearly outshine shadowed corner (${darkFarCorner})`,
  );
});
