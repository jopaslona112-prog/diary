import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SNOWMAN_STUDIO_SECTIONS,
  TREE_STUDIO_SECTIONS,
  getMobileStudioSummary,
  resolveMobileTabTap,
} from './snowGlobeHudState';

test('resolveMobileTabTap opens drawer when closed, switches tabs when open, and toggles closed on repeat tap', () => {
  assert.deepEqual(resolveMobileTabTap('tree', 'tree', false), {
    nextTab: 'tree',
    nextDrawerOpen: true,
  });

  assert.deepEqual(resolveMobileTabTap('tree', 'snowman', false), {
    nextTab: 'snowman',
    nextDrawerOpen: true,
  });

  assert.deepEqual(resolveMobileTabTap('tree', 'snowman', true), {
    nextTab: 'snowman',
    nextDrawerOpen: true,
  });

  assert.deepEqual(resolveMobileTabTap('snowman', 'snowman', true), {
    nextTab: 'snowman',
    nextDrawerOpen: false,
  });
});

test('studio sub-sections cover tree and snowman customization cleanly in 3 focused groups each', () => {
  assert.deepEqual(
    TREE_STUDIO_SECTIONS.map((s) => s.id),
    ['form', 'lights', 'ornaments'],
  );
  assert.deepEqual(
    SNOWMAN_STUDIO_SECTIONS.map((s) => s.id),
    ['build', 'outfit', 'face'],
  );
});

test('getMobileStudioSummary returns concise Russian status labels for tree, remove mode, and snowman', () => {
  assert.equal(
    getMobileStudioSummary({
      activeTab: 'tree',
      ornamentCount: 6,
      maxOrnaments: 28,
      snowmanStage: 2,
      ornamentToolMode: 'place',
    }),
    'Игрушки · 6/28',
  );

  assert.equal(
    getMobileStudioSummary({
      activeTab: 'tree',
      ornamentCount: 6,
      maxOrnaments: 28,
      snowmanStage: 2,
      ornamentToolMode: 'remove',
    }),
    'Снятие игрушек · 6/28',
  );

  assert.equal(
    getMobileStudioSummary({
      activeTab: 'snowman',
      ornamentCount: 6,
      maxOrnaments: 28,
      snowmanStage: 3,
      ornamentToolMode: 'place',
    }),
    'Снеговик · 3/3',
  );
});
