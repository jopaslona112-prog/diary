import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateMagentaKeyPixel,
  evaluateVolumetricTreeParallaxOffset,
  verifyVolumetricTreeClearances,
  VOLUMETRIC_COURTYARD_TREES,
} from './chromaKeyCutoutMath';

test('evaluateMagentaKeyPixel cleanly strips #FF00FF chroma background to alpha 0', () => {
  const [, , , aPure] = evaluateMagentaKeyPixel(255, 0, 255);
  assert.equal(aPure, 0);

  const [, , , aNear] = evaluateMagentaKeyPixel(242, 18, 240);
  assert.equal(aNear, 0);
});

test('evaluateMagentaKeyPixel preserves snow, pine needles, and winter bark at full opacity', () => {
  // Bright white winter snow
  const [sr, sg, sb, sa] = evaluateMagentaKeyPixel(240, 244, 250);
  assert.equal(sa, 255);
  assert.ok(sr > 210 && sg > 220 && sb > 235);

  // Dark evergreen spruce needles
  const [pr, pg, pb, pa] = evaluateMagentaKeyPixel(22, 48, 32);
  assert.equal(pa, 255);
  assert.ok(pg > pr && pb < 45);

  // Dark winter tree bark / bare twigs
  const [, , , ba] = evaluateMagentaKeyPixel(54, 48, 46);
  assert.equal(ba, 255);
});

test('evaluateMagentaKeyPixel despills magenta fringe pixels so zero pink halo survives', () => {
  // Semi-transparent anti-aliased fringe pixel between dark twig and magenta screen
  const [r, g, b, a] = evaluateMagentaKeyPixel(140, 68, 146);
  assert.ok(a > 0 && a < 255, `Expected semi-transparent fringe alpha, got ${a}`);
  // Red must NOT dominate green by large magenta spike after despill
  assert.ok(r <= g + 16, `Expected despilled red <= green + 16, got r=${r}, g=${g}`);
  assert.ok(b <= g + 40, `Expected cool despilled blue, got b=${b}, g=${g}`);
});

test('VOLUMETRIC_COURTYARD_TREES span Window 1, corner, and Window 2 with multi-depth tiers and safe clearances', () => {
  assert.ok(VOLUMETRIC_COURTYARD_TREES.length >= 8);
  const hasForeground = VOLUMETRIC_COURTYARD_TREES.some((t) => t.tier === 'foreground');
  const hasMidground = VOLUMETRIC_COURTYARD_TREES.some((t) => t.tier === 'midground');
  assert.equal(hasForeground, true);
  assert.equal(hasMidground, true);

  const clearance = verifyVolumetricTreeClearances();
  assert.equal(clearance.allOutsideRoom, true, 'All volumetric exterior trees must stay strictly outside room walls');
  assert.equal(
    clearance.allClearRoad,
    true,
    `Tree ${clearance.worstTreeId} too close to road (${clearance.minRoadClearance.toFixed(2)})`,
  );
  assert.ok(clearance.minRoadClearance >= 1.25);
});

test('evaluateVolumetricTreeParallaxOffset separates near vs mid depth in studio and locks to 0 in window-right', () => {
  const [nearX] = evaluateVolumetricTreeParallaxOffset(1, 0, 0.2, false);
  const [midX] = evaluateVolumetricTreeParallaxOffset(1, 0, 0.5, false);
  assert.ok(Math.abs(midX) > Math.abs(nearX), 'Deeper trees should shift further than foreground shrubs');

  const [lockedX, lockedY] = evaluateVolumetricTreeParallaxOffset(1, -1, 0.5, true);
  assert.equal(lockedX, 0);
  assert.equal(lockedY, 0);
});
