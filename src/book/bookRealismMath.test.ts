import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOK_REALISM_PROFILE,
  computeGutterCreaseOcclusion,
  computeLeafForeEdgeTrim,
  computeRibbonSwayOffset,
  computeSignatureBundleOffsets,
  evaluateArchedBlockProfile,
  evaluateSwallowtailNotch,
} from './bookRealismMath';

test('evaluateArchedBlockProfile flattens when book is closed and arches smoothly when open', () => {
  const closedMid = evaluateArchedBlockProfile(0.35, 0.06, 0);
  assert.equal(closedMid.archRise, 0);
  assert.equal(closedMid.foreEdgeStep, 0);

  const openSpine = evaluateArchedBlockProfile(0, 0.06, 1);
  const openMid = evaluateArchedBlockProfile(0.35, 0.06, 1);
  const openEdge = evaluateArchedBlockProfile(1, 0.06, 1);

  assert.ok(openSpine.archRise < 0.001, 'Spine edge should anchor cleanly');
  assert.ok(openMid.archRise > 0.02, 'Mid-page block should gently follow resting gutter arch');
  assert.ok(openEdge.archRise < openMid.archRise, 'Fore-edge should taper back down');
  assert.ok(openEdge.foreEdgeStep > openMid.foreEdgeStep, 'Fore-edge shingling grows toward outer edge');
});

test('computeLeafForeEdgeTrim is deterministic and strictly non-positive so leaves stay within covers', () => {
  for (let i = 0; i < 12; i++) {
    const a = computeLeafForeEdgeTrim(i);
    const b = computeLeafForeEdgeTrim(i);
    assert.equal(a, b);
    assert.ok(a <= 0, `Trim for leaf ${i} must be <= 0`);
    assert.ok(a >= -BOOK_REALISM_PROFILE.deckleJitterAmp - 1e-9);
  }
});

test('computeGutterCreaseOcclusion darkens near spine and brightens away from spine or mid-turn', () => {
  const spineRest = computeGutterCreaseOcclusion(0, 0, 1);
  const midPageRest = computeGutterCreaseOcclusion(0.5, 0, 1);
  const spineMidTurn = computeGutterCreaseOcclusion(0, 0.5, 1);

  assert.ok(spineRest < 0.8, 'Spine crease should have noticeable shadow occlusion');
  assert.ok(midPageRest > 0.99, 'Middle of page should remain unshadowed');
  assert.ok(spineMidTurn > spineRest, 'Mid-turn lifted page should receive more light in the crease');
});

test('computeRibbonSwayOffset anchors tail root at t=0 and ripples smoothly toward free tip', () => {
  const root = computeRibbonSwayOffset(0, 2.3, 1.0);
  assert.equal(root.dx, 0);
  assert.equal(root.dy, 0);

  const tipIdle = computeRibbonSwayOffset(1, 1.0, 0);
  const tipActive = computeRibbonSwayOffset(1, 1.0, 1.0);
  assert.ok(Math.abs(tipIdle.dx) < 0.01);
  assert.ok(Math.abs(tipActive.dx) > Math.abs(tipIdle.dx) || tipActive.dy > 0);
});

test('computeSignatureBundleOffsets returns balanced symmetric offsets across binding depth', () => {
  const offsets = computeSignatureBundleOffsets(7);
  assert.equal(offsets.length, BOOK_REALISM_PROFILE.signatureCount);
  assert.ok(Math.abs(offsets[0] + offsets[offsets.length - 1]) < 1e-6);
  for (let i = 1; i < offsets.length; i++) {
    assert.ok(offsets[i] > offsets[i - 1]);
  }
});

test('evaluateSwallowtailNotch peaks at ribbon center and vanishes at outer hems', () => {
  assert.equal(evaluateSwallowtailNotch(0, 0.08), 0);
  assert.equal(evaluateSwallowtailNotch(1, 0.08), 0);
  assert.ok(Math.abs(evaluateSwallowtailNotch(0.5, 0.08) - 0.08) < 1e-9);
});
