import test from 'node:test';
import assert from 'node:assert/strict';
import { getMobileGardenTabLabels, resolveMobileGardenSlotTap } from './gardenHudState';

test('resolveMobileGardenSlotTap opens sheet when closed, switches slots when open, and toggles closed on repeat tap', () => {
  assert.deepEqual(resolveMobileGardenSlotTap(1, 0, false), {
    nextSlot: 0,
    nextSheetOpen: true,
  });
  assert.deepEqual(resolveMobileGardenSlotTap(1, 1, false), {
    nextSlot: 1,
    nextSheetOpen: true,
  });
  assert.deepEqual(resolveMobileGardenSlotTap(0, 2, true), {
    nextSlot: 2,
    nextSheetOpen: true,
  });
  assert.deepEqual(resolveMobileGardenSlotTap(2, 2, true), {
    nextSlot: 2,
    nextSheetOpen: false,
  });
});

test('getMobileGardenTabLabels returns bonsai-specific labels for center slot and flower labels for side pots', () => {
  assert.deepEqual(getMobileGardenTabLabels(true), {
    plantTab: 'Вид бонсай',
    glazeTab: 'Плошка',
  });
  assert.deepEqual(getMobileGardenTabLabels(false), {
    plantTab: 'Цветы',
    glazeTab: 'Горшок',
  });
});
