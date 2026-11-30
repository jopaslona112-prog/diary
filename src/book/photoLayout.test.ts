import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAdaptiveCollageFrame, computeFullPagePlacement } from './photoLayout';

test('computeAdaptiveCollageFrame preserves 100% of 4:3 landscape photos with zero cropping', () => {
  const frame = computeAdaptiveCollageFrame(1280, 960, 904, 860, 512, 620);
  assert.equal(frame.srcX, 0);
  assert.equal(frame.srcY, 0);
  assert.equal(frame.srcW, 1280);
  assert.equal(frame.srcH, 960);
  assert.equal(frame.width, 904);
  assert.ok(Math.abs(frame.height - 678) < 1);
  assert.ok(frame.x >= 50 && frame.x + frame.width <= 974);
});

test('computeAdaptiveCollageFrame preserves 100% of portrait photos inside max bounds', () => {
  const frame = computeAdaptiveCollageFrame(900, 1200, 904, 860, 512, 620);
  assert.equal(frame.srcX, 0);
  assert.equal(frame.srcY, 0);
  assert.equal(frame.srcW, 900);
  assert.equal(frame.srcH, 1200);
  assert.equal(frame.height, 860);
  assert.ok(Math.abs(frame.width - 645) < 1);
});

test('computeFullPagePlacement preserves aspect ratio and applies straightening trim without distortion', () => {
  const p = computeFullPagePlacement(894, 1277, 1024, 1384, {
    rotationDeg: -1.9,
    zoom: 1.03,
    offsetX: -0.004,
    offsetY: -0.004,
  });
  assert.equal(p.isFullBleed, true);
  // Aspect ratio of drawn image matches source 894/1277 without horizontal squishing
  assert.ok(Math.abs(p.drawW / p.drawH - 894 / 1277) < 1e-4);
  assert.ok(p.drawH >= 1384 * 1.02 && p.drawH <= 1384 * 1.05);
  assert.ok(p.rotationRad < 0);
});

test('computeFullPagePlacement contains wide landscape photos cleanly without clipping', () => {
  const p = computeFullPagePlacement(1600, 900, 1024, 1384);
  assert.equal(p.isFullBleed, false);
  assert.ok(p.drawW <= 1024 - 72 + 0.1);
  assert.ok(Math.abs(p.drawW / p.drawH - 1600 / 900) < 1e-4);
});
