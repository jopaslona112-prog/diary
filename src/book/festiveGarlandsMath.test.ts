import test from 'node:test';
import assert from 'node:assert/strict';
import { WINDOW_ROOM_BOUNDS } from './snowMath';
import {
  buildFestiveRoomGarlandsLayout,
  evaluateFestiveBulbTwinkle,
} from './festiveGarlandsMath';

test('buildFestiveRoomGarlandsLayout creates lush multi-zone garlands without blocking window center sightlines', () => {
  const full = buildFestiveRoomGarlandsLayout(false);
  const compact = buildFestiveRoomGarlandsLayout(true);

  assert.ok(full.wireStrands.length >= 10, 'expected top valance, transom double, 2 mullions, 2 sides, sill, left wall, curtain, right window, and desk strands');
  assert.ok(full.bulbs.length >= 120, `expected generous festive bulb count, got ${full.bulbs.length}`);
  assert.ok(full.pineTufts.length >= 100, `expected lush evergreen pine tufts, got ${full.pineTufts.length}`);
  assert.ok(full.baubles.length >= 18, `expected festive baubles, got ${full.baubles.length}`);
  assert.equal(full.starLanterns.length, 2, 'expected 2 hanging New Year paper star lanterns');
  assert.ok(compact.pineTufts.length < full.pineTufts.length, 'compact mobile mode should trim pine tufts');

  // Verify bulbs stay along structural window rails (sill, horizontal transom bar 1.66..2.04,
  // vertical wooden mullions, or top valance) so Napoleon, Moon, Santa, and courtyard stay clear!
  const windowW = WINDOW_ROOM_BOUNDS.windowRightX - WINDOW_ROOM_BOUNDS.windowLeftX;
  const leftMullionX = WINDOW_ROOM_BOUNDS.windowLeftX + windowW * 0.24;
  const rightMullionX = WINDOW_ROOM_BOUNDS.windowRightX - windowW * 0.24;
  const centerLeftX = WINDOW_ROOM_BOUNDS.windowLeftX + 0.35;
  const centerRightX = WINDOW_ROOM_BOUNDS.windowRightX - 0.35;

  for (const b of full.bulbs) {
    const isFrontWall = Math.abs(b.z - WINDOW_ROOM_BOUNDS.wallFrontZ) < 0.35;
    const hugsVerticalMullion =
      Math.abs(b.x - leftMullionX) <= 0.08 || Math.abs(b.x - rightMullionX) <= 0.08;
    if (isFrontWall && !hugsVerticalMullion && b.x > centerLeftX && b.x < centerRightX) {
      const blocksLowerPane = b.y > WINDOW_ROOM_BOUNDS.windowSillY + 0.35 && b.y < 1.66;
      const blocksUpperPane = b.y > 2.04 && b.y < WINDOW_ROOM_BOUNDS.windowTopY - 0.35;
      assert.equal(
        blocksLowerPane || blocksUpperPane,
        false,
        `bulb at (${b.x.toFixed(2)}, ${b.y.toFixed(2)}) blocks open window glass`,
      );
    }
  }

  // Hanging New Year star lanterns must stay in the outer left/right panes, clear of center pane
  for (const star of full.starLanterns) {
    assert.ok(
      star.x < leftMullionX - 0.25 || star.x > rightMullionX + 0.25,
      `star lantern at x=${star.x} should stay in outer window panes clear of Napoleon/Moon/Santa`,
    );
  }
});

test('evaluateFestiveBulbTwinkle shines brightest in twilight/lamp, softens in daylight, and steadies in reduced motion', () => {
  const twilight = evaluateFestiveBulbTwinkle(3, 1.2, 4.5, 'twilight', false, false);
  const lamp = evaluateFestiveBulbTwinkle(3, 1.2, 4.5, 'lamp', false, false);
  const daylight = evaluateFestiveBulbTwinkle(3, 1.2, 4.5, 'daylight', false, false);
  const blood = evaluateFestiveBulbTwinkle(3, 1.2, 4.5, 'twilight', true, false);

  assert.ok(twilight > daylight * 1.8);
  assert.ok(lamp > daylight * 1.5);
  assert.ok(blood > 0.7);

  const rmA = evaluateFestiveBulbTwinkle(2, 0.5, 1.0, 'twilight', false, true);
  const rmB = evaluateFestiveBulbTwinkle(2, 0.5, 9.5, 'twilight', false, true);
  assert.equal(rmA, rmB);
});
