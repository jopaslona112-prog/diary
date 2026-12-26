import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeNapoleonWindowWorldPosition,
  cycleNapoleonReaction,
  evaluateNapoleonReactionPose,
  extractNapoleonCutoutRgba,
  isNapoleonBackgroundPixel,
  NAPOLEON_HIT_PROXY_SIZE,
  NAPOLEON_WINDOW_PLACEMENT,
  resolveNapoleonWindowMoodStyle,
} from './windowNapoleonMath';
import { UNIFIED_PANORAMA_LAYOUT } from './unifiedCourtyardPanoramaMath';

test('isNapoleonBackgroundPixel strips mint classroom wall and top-left blackboard while preserving Napoleon', () => {
  // Mint classroom wall samples from photo
  assert.equal(isNapoleonBackgroundPixel(154, 177, 163, 0.85, 0.35), true);
  assert.equal(isNapoleonBackgroundPixel(141, 170, 156, 0.72, 0.15), true);
  assert.equal(isNapoleonBackgroundPixel(167, 189, 180, 0.12, 0.55), true);

  // Top-left dark blackboard & metallic frame
  assert.equal(isNapoleonBackgroundPixel(30, 41, 36, 0.10, 0.10), true);
  assert.equal(isNapoleonBackgroundPixel(150, 156, 152, 0.22, 0.21), true);

  // Napoleon foreground samples (face, hair, waistcoat, red sash, dark jacket)
  assert.equal(isNapoleonBackgroundPixel(203, 165, 172, 0.45, 0.20), false);
  assert.equal(isNapoleonBackgroundPixel(83, 64, 68, 0.48, 0.10), false);
  assert.equal(isNapoleonBackgroundPixel(195, 182, 186, 0.48, 0.65), false);
  assert.equal(isNapoleonBackgroundPixel(160, 105, 131, 0.48, 0.70), false);
  assert.equal(isNapoleonBackgroundPixel(47, 47, 47, 0.70, 0.60), false);
});

test('extractNapoleonCutoutRgba flood-fills border mint background to alpha=0 and keeps interior figure opaque', () => {
  const w = 7;
  const h = 7;
  const rgba = new Uint8ClampedArray(w * h * 4);

  // Fill entire image with mint classroom wall
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = 148;
    rgba[i * 4 + 1] = 174;
    rgba[i * 4 + 2] = 160;
    rgba[i * 4 + 3] = 255;
  }

  // Paint a 3x3 Napoleon face/torso block in the center (x=2..4, y=2..4)
  for (let y = 2; y <= 4; y++) {
    for (let x = 2; x <= 4; x++) {
      const o = (y * w + x) * 4;
      rgba[o] = 200;
      rgba[o + 1] = 165;
      rgba[o + 2] = 170;
      rgba[o + 3] = 255;
    }
  }
  // Put an isolated mint-ish pixel strictly INSIDE the center (x=3, y=3) to verify no interior hole
  const inner = (3 * w + 3) * 4;
  rgba[inner] = 145;
  rgba[inner + 1] = 165;
  rgba[inner + 2] = 155;

  const out = extractNapoleonCutoutRgba(rgba, w, h);

  // Outer border mint pixel must be completely transparent
  assert.equal(out[3], 0);
  assert.equal(out[((0 * w + 6) * 4) + 3], 0);

  // Strictly interior pixel (3,3) must remain fully opaque (no hole!)
  assert.equal(out[inner + 3], 255);

  // Edge contour pixel (2,3) should be softly anti-aliased (non-zero, < 255)
  const edgeAlpha = out[((3 * w + 2) * 4) + 3];
  assert.ok(edgeAlpha > 100 && edgeAlpha < 255, `Expected soft fringe alpha, got ${edgeAlpha}`);
});

test('Napoleon window placement locks cleanly onto the glowing 3rd-floor front apartment balcony', () => {
  assert.ok(
    NAPOLEON_WINDOW_PLACEMENT.uBack >= 0.46 && NAPOLEON_WINDOW_PLACEMENT.uBack <= 0.505,
    'Napoleon should sit horizontally inside the bright 3rd-floor balcony window',
  );
  assert.ok(
    NAPOLEON_WINDOW_PLACEMENT.vCenter >= 0.418 && NAPOLEON_WINDOW_PLACEMENT.vCenter <= 0.462,
    'Napoleon should sit vertically inside the bright 3rd-floor balcony glass',
  );

  const pos = computeNapoleonWindowWorldPosition();
  assert.ok(Number.isFinite(pos.x) && Number.isFinite(pos.y) && Number.isFinite(pos.z));
  assert.ok(
    Math.abs(pos.z - (UNIFIED_PANORAMA_LAYOUT.zBack + NAPOLEON_WINDOW_PLACEMENT.inwardOffset)) < 0.01,
    'Napoleon mesh should sit right in front of the Window 1 cyclorama plane without Z-fighting',
  );

  const lamp = resolveNapoleonWindowMoodStyle('lamp', false);
  const daylight = resolveNapoleonWindowMoodStyle('daylight', false);
  const blood = resolveNapoleonWindowMoodStyle('lamp', true);
  assert.ok(lamp.opacity > 0.85 && daylight.opacity > 0.8 && blood.opacity > 0.9);
  assert.notEqual(lamp.tintHex, daylight.tintHex);
  assert.notEqual(lamp.tintHex, blood.tintHex);
});

test('Napoleon Easter egg cycles all 4 playful reactions and animates finite poses cleanly', () => {
  assert.ok(NAPOLEON_HIT_PROXY_SIZE.width > 0.4 && NAPOLEON_HIT_PROXY_SIZE.height > 0.35);

  const r1 = cycleNapoleonReaction(0);
  const r2 = cycleNapoleonReaction(1);
  const r3 = cycleNapoleonReaction(2);
  const r4 = cycleNapoleonReaction(3);
  const r5 = cycleNapoleonReaction(4);

  assert.equal(r1.kind, 'salute');
  assert.equal(r2.kind, 'peek-hide');
  assert.equal(r3.kind, 'spin');
  assert.equal(r4.kind, 'quote');
  assert.equal(r5.kind, 'salute');
  assert.ok(r1.caption.length > 4 && r4.caption.length > 4);

  const rest = evaluateNapoleonReactionPose(null, 0, 1, false);
  assert.equal(rest.scaleX, 1);
  assert.equal(rest.scaleY, 1);
  assert.equal(rest.offsetY, 0);

  const hovered = evaluateNapoleonReactionPose(null, 0, 1, true);
  assert.ok(hovered.offsetY > 0 && hovered.rotZ > 0 && hovered.windowGlowBoost > 0);

  const saluteMid = evaluateNapoleonReactionPose('salute', r1.durationSec * 0.4, r1.durationSec, false);
  assert.ok(saluteMid.offsetY > 0 && Math.abs(saluteMid.rotZ) > 0.01);

  const duckMid = evaluateNapoleonReactionPose('peek-hide', r2.durationSec * 0.35, r2.durationSec, false);
  assert.ok(duckMid.offsetY < -0.05, 'peek-hide should duck downward behind the sill');

  const spinMid = evaluateNapoleonReactionPose('spin', r3.durationSec * 0.5, r3.durationSec, false);
  assert.ok(Math.abs(spinMid.rotY) > 1.5, 'spin should rotate around Y');

  const quoteMid = evaluateNapoleonReactionPose('quote', r4.durationSec * 0.5, r4.durationSec, false);
  assert.ok(quoteMid.windowGlowBoost > 0.1);

  // After duration ends, returns cleanly to rest
  const settled = evaluateNapoleonReactionPose('spin', r3.durationSec + 0.2, r3.durationSec, false);
  assert.equal(settled.rotY, 0);
  assert.equal(settled.scaleX, 1);
  assert.equal(settled.scaleY, 1);
});
