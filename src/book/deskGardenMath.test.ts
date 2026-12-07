import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CORNER_WING_METRICS,
  DESK_GARDEN_SLOTS,
  GARDEN_CAMERA_PRESET,
  PLANT_SPECIES_CATALOG,
  POT_GLAZE_CATALOG,
  createDefaultDeskGardenState,
  isBonsaiSpecies,
  isCameraPresetWithinLimits,
  sanitizeDeskGardenState,
  setDeskGardenStickBugEnabled,
  setGardenSlotGlaze,
  setGardenSlotPlant,
} from './deskGardenMath';
import { computeResponsiveCameraFrame } from './bookMath';
import { EXTENDED_DESK_METRICS, TROY_DIORAMA_PLACEMENT } from './troyDioramaMath';

test('garden preset adapts cleanly to portrait mobile without throwing and pulls back to frame all 3 pots', () => {
  const mobile = computeResponsiveCameraFrame(
    'garden',
    GARDEN_CAMERA_PRESET.pos,
    GARDEN_CAMERA_PRESET.target,
    390 / 844,
  );
  for (const n of [...mobile.pos, ...mobile.target, mobile.fov]) {
    assert.ok(Number.isFinite(n));
  }
  const desktopDist = Math.hypot(
    GARDEN_CAMERA_PRESET.pos[0] - GARDEN_CAMERA_PRESET.target[0],
    GARDEN_CAMERA_PRESET.pos[1] - GARDEN_CAMERA_PRESET.target[1],
    GARDEN_CAMERA_PRESET.pos[2] - GARDEN_CAMERA_PRESET.target[2],
  );
  const mobileDist = Math.hypot(
    mobile.pos[0] - mobile.target[0],
    mobile.pos[1] - mobile.target[1],
    mobile.pos[2] - mobile.target[2],
  );
  assert.ok(mobileDist > desktopDist * 1.4, 'mobile portrait should pull back to frame all 3 pots');
});

test('L-shaped corner desk wing joins flush with main desk left edge and Troy-side front edge', () => {
  assert.equal(CORNER_WING_METRICS.wingLeftX, EXTENDED_DESK_METRICS.deskLeftX);
  assert.equal(CORNER_WING_METRICS.wingBackZ, EXTENDED_DESK_METRICS.deskFrontZ);
  assert.equal(CORNER_WING_METRICS.deskThickness, EXTENDED_DESK_METRICS.deskThickness);
  assert.ok(CORNER_WING_METRICS.wingLength >= 3.2);
  assert.ok(CORNER_WING_METRICS.wingWidth >= 2.0);
});

test('L-shaped corner desk wing clears Battle of Troy diorama and Troy inspection camera', () => {
  const troyMaxZ = TROY_DIORAMA_PLACEMENT.centerZ + TROY_DIORAMA_PLACEMENT.depth * 0.5;
  assert.ok(
    CORNER_WING_METRICS.wingBackZ > troyMaxZ + 0.8,
    'corner wing must begin cleanly forward of Troy diorama',
  );
  // Troy camera X must stay comfortably to the right of the wing inner edge in the L-elbow
  assert.ok(
    TROY_DIORAMA_PLACEMENT.cameraPos[0] > CORNER_WING_METRICS.wingRightX + 0.25,
    'Troy camera must sit cleanly in the inner L-elbow without intersecting the wing',
  );
});

test('three desk planters are ordered left-to-right from camera with enlarged dedicated bonsai in the center', () => {
  assert.equal(DESK_GARDEN_SLOTS.length, 3);
  assert.equal(DESK_GARDEN_SLOTS[0].shortLabel, 'Горшок 1');
  assert.equal(DESK_GARDEN_SLOTS[1].isCenterBonsai, true);
  assert.equal(DESK_GARDEN_SLOTS[2].shortLabel, 'Горшок 3');
  assert.equal(DESK_GARDEN_SLOTS[0].isCenterBonsai, false);
  assert.equal(DESK_GARDEN_SLOTS[2].isCenterBonsai, false);

  // Camera sits at +X looking toward -X, so screen-left is larger +Z and screen-right is smaller Z
  assert.ok(
    DESK_GARDEN_SLOTS[0].z > DESK_GARDEN_SLOTS[1].z &&
      DESK_GARDEN_SLOTS[1].z > DESK_GARDEN_SLOTS[2].z,
    'Pot 1 must be leftmost on screen, Bonsai in center, Pot 3 rightmost',
  );
  assert.ok(
    DESK_GARDEN_SLOTS[1].footprintRadius > DESK_GARDEN_SLOTS[0].footprintRadius * 1.4,
    'Center bonsai pot must be noticeably larger than the side flower pots',
  );

  for (const slot of DESK_GARDEN_SLOTS) {
    assert.ok(slot.x - slot.footprintRadius > CORNER_WING_METRICS.wingLeftX + 0.15);
    assert.ok(slot.x + slot.footprintRadius < CORNER_WING_METRICS.wingRightX - 0.15);
    assert.ok(slot.z - slot.footprintRadius > CORNER_WING_METRICS.wingBackZ + 0.1);
    assert.ok(slot.z + slot.footprintRadius < CORNER_WING_METRICS.wingFrontZ - 0.2);
  }

  // Middle bonsai slot sits strictly centered in Z between outer flower pots
  const midZ = (DESK_GARDEN_SLOTS[0].z + DESK_GARDEN_SLOTS[2].z) * 0.5;
  assert.ok(Math.abs(DESK_GARDEN_SLOTS[1].z - midZ) < 0.01);

  // Pairwise non-overlapping footprints with clear tabletop breathing room
  for (let i = 0; i < DESK_GARDEN_SLOTS.length; i++) {
    for (let j = i + 1; j < DESK_GARDEN_SLOTS.length; j++) {
      const a = DESK_GARDEN_SLOTS[i];
      const b = DESK_GARDEN_SLOTS[j];
      const dist = Math.hypot(a.x - b.x, a.z - b.z);
      assert.ok(dist > a.footprintRadius + b.footprintRadius + 0.25);
    }
  }
});

test('garden inspection camera preset sits strictly within room OrbitControls bounds', () => {
  assert.equal(
    isCameraPresetWithinLimits(GARDEN_CAMERA_PRESET.pos, GARDEN_CAMERA_PRESET.target),
    true,
  );
});

test('plant catalog, dedicated bonsai middle slot, and resilient sanitization work as expected', () => {
  const flowers = PLANT_SPECIES_CATALOG.filter((p) => p.category === 'flower');
  const bonsais = PLANT_SPECIES_CATALOG.filter((p) => p.category === 'bonsai');
  assert.ok(flowers.length >= 8);
  assert.ok(bonsais.length >= 4);
  assert.ok(POT_GLAZE_CATALOG.length >= 5);

  const initial = createDefaultDeskGardenState();
  assert.equal(isBonsaiSpecies(initial.slots[1].plant), true);
  assert.equal(isBonsaiSpecies(initial.slots[0].plant), false);
  assert.equal(isBonsaiSpecies(initial.slots[2].plant), false);

  const replanted = setGardenSlotPlant(initial, 0, 'sunflower');
  assert.equal(replanted.slots[0].plant, 'sunflower');
  assert.equal(initial.slots[0].plant, 'tulip'); // immutable

  // Middle bonsai slot refuses non-bonsai flowers, and side pots refuse bonsai trees
  assert.equal(setGardenSlotPlant(replanted, 1, 'rose').slots[1].plant, initial.slots[1].plant);
  assert.equal(setGardenSlotPlant(replanted, 1, 'bonsai-sakura').slots[1].plant, 'bonsai-sakura');
  assert.equal(setGardenSlotPlant(replanted, 2, 'bonsai-maple').slots[2].plant, initial.slots[2].plant);

  const glazed = setGardenSlotGlaze(replanted, 2, 'emerald');
  assert.equal(glazed.slots[2].glaze, 'emerald');

  const sanitized = sanitizeDeskGardenState({
    slots: [
      { plant: 'orchid', glaze: 'slate' },
      { plant: 'rose', glaze: 'cobalt' }, // invalid in center bonsai slot -> falls back to bonsai-pine
      { plant: 'bonsai-sakura', glaze: 'unknown-glaze' }, // invalid in side pot -> falls back to lavender
    ],
  });
  assert.equal(sanitized.slots[0].plant, 'orchid');
  assert.equal(sanitized.slots[0].glaze, 'slate');
  assert.equal(sanitized.slots[1].plant, 'bonsai-pine');
  assert.equal(sanitized.slots[1].glaze, 'cobalt');
  assert.equal(sanitized.slots[2].plant, 'lavender');
  assert.equal(sanitized.slots[2].glaze, initial.slots[2].glaze);
  assert.equal(sanitized.stickBugEnabled, true);

  assert.equal(initial.stickBugEnabled, true);
  const disabled = setDeskGardenStickBugEnabled(initial, false);
  assert.equal(disabled.stickBugEnabled, false);
  assert.equal(initial.stickBugEnabled, true);
  assert.equal(sanitizeDeskGardenState({ slots: initial.slots, stickBugEnabled: false }).stickBugEnabled, false);
});
