import test from 'node:test';
import assert from 'node:assert/strict';
import { PLUSH_DESK_PLACEMENT } from './plushGeometry';
import {
  SNOWGLOBE_DESK_PLACEMENT,
  SNOWGLOBE_STORAGE_KEY,
  computeOrnamentLocalPosition,
  createAlcoveSnowField,
  createDefaultSnowGlobeState,
  createDomeSnowField,
  evaluateTreeOuterRadius,
  generateBalancedOrnamentSlot,
  isCloseEnoughToEnterSnowGlobe,
  loadSnowGlobeState,
  parseSnowGlobeState,
  projectLocalHitToOrnament,
  removeOrnamentById,
  saveSnowGlobeState,
  stepAlcoveSnowField,
  stepDomeSnowField,
} from './snowGlobeMath';

test('desk snow globe placement sits cleanly to the right of the plush figurine without overlap', () => {
  assert.ok(
    SNOWGLOBE_DESK_PLACEMENT.x > PLUSH_DESK_PLACEMENT.x,
    'Snow globe should sit to the right (+X) of the plush figurine',
  );
  const centerDist = Math.hypot(
    SNOWGLOBE_DESK_PLACEMENT.x - PLUSH_DESK_PLACEMENT.x,
    SNOWGLOBE_DESK_PLACEMENT.z - PLUSH_DESK_PLACEMENT.z,
  );
  const minClearance = PLUSH_DESK_PLACEMENT.footprintRadius + SNOWGLOBE_DESK_PLACEMENT.domeRadius + 0.1;
  assert.ok(
    centerDist >= minClearance,
    `Expected clean clearance >= ${minClearance.toFixed(2)}, got ${centerDist.toFixed(2)}`,
  );
  assert.ok(SNOWGLOBE_DESK_PLACEMENT.x + SNOWGLOBE_DESK_PLACEMENT.domeRadius < 4.55);
});

test('portal entry check triggers when inspecting snow globe close-up and stays false from afar', () => {
  assert.equal(isCloseEnoughToEnterSnowGlobe([0.1, 3.8, 4.9], 'studio'), false);
  assert.equal(isCloseEnoughToEnterSnowGlobe([0.1, 3.8, 4.9], 'snowglobe'), true);
  assert.equal(
    isCloseEnoughToEnterSnowGlobe(SNOWGLOBE_DESK_PLACEMENT.inspectCameraPos, 'free'),
    true,
  );
});

test('tree ornament radius tapers toward the crown and round-trips hit projection cleanly', () => {
  const lowerR = evaluateTreeOuterRadius(0.15, 3);
  const upperR = evaluateTreeOuterRadius(0.82, 3);
  assert.ok(lowerR > upperR * 2, `Lower boughs (${lowerR}) should be much wider than crown (${upperR})`);

  const placed = computeOrnamentLocalPosition({ heightNorm: 0.42, angleRad: 1.25 }, 3);
  const projected = projectLocalHitToOrnament(placed.x, placed.y, placed.z, 3);
  assert.ok(Math.abs(projected.heightNorm - 0.42) < 0.01);
  assert.ok(Math.abs(projected.angleRad - 1.25) < 0.02);
});

test('removeOrnamentById removes only the targeted ornament without mutating input', () => {
  const initial = [
    { id: 'a', kind: 'bauble' as const, color: '#c42430', heightNorm: 0.3, angleRad: 0.5, scale: 1 },
    { id: 'b', kind: 'lantern' as const, color: '#e2b44e', heightNorm: 0.5, angleRad: 1.5, scale: 1 },
    { id: 'c', kind: 'gingerbread' as const, color: '#d47448', heightNorm: 0.7, angleRad: 2.5, scale: 1 },
  ];
  const next = removeOrnamentById(initial, 'b');
  assert.equal(initial.length, 3);
  assert.deepEqual(
    next.map((o) => o.id),
    ['a', 'c'],
  );
});

test('generateBalancedOrnamentSlot distributes ornaments across distinct heights and angles', () => {
  const existing = [];
  for (let i = 0; i < 8; i++) {
    const slot = generateBalancedOrnamentSlot(existing, i);
    assert.ok(slot.heightNorm >= 0.1 && slot.heightNorm <= 0.9);
    assert.ok(slot.angleRad >= 0 && slot.angleRad < Math.PI * 2);
    existing.push({
      id: `o-${i}`,
      kind: 'bauble' as const,
      color: '#c42430',
      heightNorm: slot.heightNorm,
      angleRad: slot.angleRad,
      scale: 1,
    });
  }
  const uniqueHeights = new Set(existing.map((o) => o.heightNorm.toFixed(2)));
  assert.ok(uniqueHeights.size >= 6);
});

test('snow globe state round-trips all expanded options through storage and sanitizes malformed payloads', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };

  const state = createDefaultSnowGlobeState();
  assert.equal(state.snowfallEnabled, true);
  state.snowfallEnabled = false;
  state.tree.stage = 3;
  state.tree.topper = 'star';
  state.tree.garland = 'candles';
  state.tree.beads = 'gold-beads';
  state.tree.skirt = 'velvet';
  state.tree.gifts = true;
  state.tree.ornaments.push(
    {
      id: 'test-1',
      kind: 'lantern',
      color: '#e2b44e',
      heightNorm: 0.38,
      angleRad: 2.1,
      scale: 1.1,
    },
    {
      id: 'test-2',
      kind: 'gingerbread',
      color: '#d47448',
      heightNorm: 0.56,
      angleRad: 0.9,
      scale: 1.0,
    },
  );
  state.snowman.stage = 3;
  state.snowman.hat = 'ushanka';
  state.snowman.scarf = 'plaid';
  state.snowman.eyes = 'glasses';
  state.snowman.arms = 'lantern';
  state.snowman.accessory = 'cocoa';

  saveSnowGlobeState(state, mockStorage);
  assert.ok(map.has(SNOWGLOBE_STORAGE_KEY));

  const restored = loadSnowGlobeState(mockStorage);
  assert.equal(restored.snowfallEnabled, false);
  assert.equal(restored.tree.stage, 3);
  assert.equal(restored.tree.garland, 'candles');
  assert.equal(restored.tree.beads, 'gold-beads');
  assert.equal(restored.tree.skirt, 'velvet');
  assert.equal(restored.tree.ornaments.length, 2);
  assert.equal(restored.tree.ornaments[0].kind, 'lantern');
  assert.equal(restored.tree.ornaments[1].kind, 'gingerbread');
  assert.equal(restored.snowman.hat, 'ushanka');
  assert.equal(restored.snowman.scarf, 'plaid');
  assert.equal(restored.snowman.eyes, 'glasses');
  assert.equal(restored.snowman.arms, 'lantern');
  assert.equal(restored.snowman.accessory, 'cocoa');

  const fallback = parseSnowGlobeState('{not valid json');
  assert.equal(fallback.snowfallEnabled, true);
  assert.equal(fallback.tree.stage, 1);
  assert.equal(fallback.snowman.stage, 0);
  assert.equal(fallback.tree.beads, 'none');
  assert.equal(fallback.snowman.accessory, 'none');

  const sanitized = parseSnowGlobeState(
    JSON.stringify({
      version: 1,
      tree: {
        stage: 99,
        topper: 'bogus',
        beads: 'fake',
        ornaments: [{ id: 'x', kind: 'unknown', color: 'bad', heightNorm: 9, angleRad: -1, scale: 5 }],
      },
      snowman: { stage: -3, hat: 'invalid', scarf: 'nope', accessory: 'weird' },
    }),
  );
  assert.equal(sanitized.snowfallEnabled, true);
  assert.equal(sanitized.tree.stage, 3);
  assert.equal(sanitized.tree.topper, 'none');
  assert.equal(sanitized.tree.beads, 'none');
  assert.equal(sanitized.tree.ornaments[0].kind, 'bauble');
  assert.equal(sanitized.tree.ornaments[0].heightNorm, 0.91);
  assert.equal(sanitized.snowman.stage, 0);
  assert.equal(sanitized.snowman.hat, 'tophat');
  assert.equal(sanitized.snowman.accessory, 'none');
});

test('dome snow particles stay strictly within the glass sphere and alcove snow drifts downward', () => {
  const maxR = 0.395;
  const dome = createDomeSnowField(48, maxR);
  for (let step = 0; step < 30; step++) {
    stepDomeSnowField(dome, 0.033, step * 0.033, maxR, step < 8 ? 0.9 : 0.05);
  }
  for (let i = 0; i < dome.count; i++) {
    const r = Math.hypot(
      dome.positions[i * 3],
      dome.positions[i * 3 + 1],
      dome.positions[i * 3 + 2],
    );
    assert.ok(r <= maxR * 0.92, `Dome snowflake ${i} escaped glass radius: ${r}`);
  }

  const alcove = createAlcoveSnowField(40, 4.5, 0.05, 5.2);
  const initialY = alcove.positions[1];
  stepAlcoveSnowField(alcove, 0.05, 1.0, 4.5, 0.05, 5.2);
  assert.ok(alcove.positions[1] < initialY || alcove.positions[1] === 5.2);
});
