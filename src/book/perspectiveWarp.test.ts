import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyHomography,
  compositeQuadOverlay,
  computeUnitSquareToQuadHomography,
  sharpenRgbaPixels,
  warpQuadPixels,
  type SourceQuad,
} from './perspectiveWarp';

test('computeUnitSquareToQuadHomography maps all four unit square corners exactly to source quad corners', () => {
  const quad: SourceQuad = {
    topLeft: { x: 0.045, y: 0.267 },
    topRight: { x: 0.422, y: 0.166 },
    bottomRight: { x: 0.592, y: 0.765 },
    bottomLeft: { x: 0.167, y: 0.942 },
  };
  const srcW = 1280;
  const srcH = 1032;
  const H = computeUnitSquareToQuadHomography(quad, srcW, srcH);

  const tl = applyHomography(H, 0, 0);
  const tr = applyHomography(H, 1, 0);
  const br = applyHomography(H, 1, 1);
  const bl = applyHomography(H, 0, 1);

  assert.ok(Math.abs(tl.x - quad.topLeft.x * srcW) < 1e-4);
  assert.ok(Math.abs(tl.y - quad.topLeft.y * srcH) < 1e-4);
  assert.ok(Math.abs(tr.x - quad.topRight.x * srcW) < 1e-4);
  assert.ok(Math.abs(tr.y - quad.topRight.y * srcH) < 1e-4);
  assert.ok(Math.abs(br.x - quad.bottomRight.x * srcW) < 1e-4);
  assert.ok(Math.abs(br.y - quad.bottomRight.y * srcH) < 1e-4);
  assert.ok(Math.abs(bl.x - quad.bottomLeft.x * srcW) < 1e-4);
  assert.ok(Math.abs(bl.y - quad.bottomLeft.y * srcH) < 1e-4);
});

test('warpQuadPixels samples exact corner colors from a tilted quadrilateral', () => {
  const srcW = 10;
  const srcH = 10;
  const src = new Uint8ClampedArray(srcW * srcH * 4);

  // Paint (x=2..7, y=2..7) with distinct red gradient based on x and green based on y
  for (let y = 0; y < srcH; y++) {
    for (let x = 0; x < srcW; x++) {
      const i = (y * srcW + x) * 4;
      src[i] = x * 25;
      src[i + 1] = y * 25;
      src[i + 2] = 120;
      src[i + 3] = 255;
    }
  }

  const quad: SourceQuad = {
    topLeft: { x: 2 / 9, y: 2 / 9 },
    topRight: { x: 7 / 9, y: 2 / 9 },
    bottomRight: { x: 7 / 9, y: 7 / 9 },
    bottomLeft: { x: 2 / 9, y: 7 / 9 },
  };

  const dstW = 6;
  const dstH = 6;
  const dst = new Uint8ClampedArray(dstW * dstH * 4);
  warpQuadPixels(src, srcW, srcH, quad, dst, dstW, dstH);

  // Top-left output pixel should match src(2, 2) -> (50, 50, 120)
  assert.equal(dst[0], 50);
  assert.equal(dst[1], 50);
  assert.equal(dst[2], 120);

  // Bottom-right output pixel should match src(7, 7) -> (175, 175, 120)
  const last = (dstW * dstH - 1) * 4;
  assert.equal(dst[last], 175);
  assert.equal(dst[last + 1], 175);
  assert.equal(dst[last + 2], 120);
});

test('sharpenRgbaPixels leaves flat colors unchanged and boosts local edge contrast', () => {
  const w = 5;
  const h = 5;
  const flat = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < flat.length; i += 4) {
    flat[i] = 120;
    flat[i + 1] = 150;
    flat[i + 2] = 180;
    flat[i + 3] = 255;
  }
  sharpenRgbaPixels(flat, w, h, 0.5);
  const centerIdx = (2 * w + 2) * 4;
  assert.equal(flat[centerIdx], 120);
  assert.equal(flat[centerIdx + 1], 150);
  assert.equal(flat[centerIdx + 2], 180);

  // Single bright pixel surrounded by darker background should become even brighter
  const edge = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < edge.length; i += 4) {
    edge[i] = 100;
    edge[i + 1] = 100;
    edge[i + 2] = 100;
    edge[i + 3] = 255;
  }
  edge[centerIdx] = 140;
  edge[centerIdx + 1] = 140;
  edge[centerIdx + 2] = 140;
  sharpenRgbaPixels(edge, w, h, 0.5);
  // 140 * (1 + 2) - 0.5 * (4 * 100) = 420 - 200 = 220
  assert.equal(edge[centerIdx], 220);
  assert.equal(edge[centerIdx + 3], 255);
});

test('compositeQuadOverlay blends covered region seamlessly while preserving uncovered base pixels', () => {
  const dstW = 20;
  const dstH = 20;
  const dst = new Uint8ClampedArray(dstW * dstH * 4);
  for (let i = 0; i < dst.length; i += 4) {
    dst[i] = 40;
    dst[i + 1] = 80;
    dst[i + 2] = 120;
    dst[i + 3] = 255;
  }

  const srcW = 20;
  const srcH = 20;
  const src = new Uint8ClampedArray(srcW * srcH * 4);
  for (let i = 0; i < src.length; i += 4) {
    src[i] = 200;
    src[i + 1] = 180;
    src[i + 2] = 160;
    src[i + 3] = 255;
  }

  // Quad maps destination x in [0.5..1.0] into src x in [0..1.0], leaving left half uncovered
  const partialQuad: SourceQuad = {
    topLeft: { x: -1.0, y: 0.0 },
    topRight: { x: 1.0, y: 0.0 },
    bottomRight: { x: 1.0, y: 1.0 },
    bottomLeft: { x: -1.0, y: 1.0 },
  };

  compositeQuadOverlay(src, srcW, srcH, partialQuad, dst, dstW, dstH, 2, 1);

  // Uncovered left edge pixel remains untouched base color
  const leftIdx = (10 * dstW + 2) * 4;
  assert.equal(dst[leftIdx], 40);
  assert.equal(dst[leftIdx + 1], 80);
  assert.equal(dst[leftIdx + 2], 120);

  // Covered interior pixel on the right is updated from overlay
  const rightIdx = (10 * dstW + 15) * 4;
  assert.ok(dst[rightIdx] > 100, 'covered pixel adopts overlay detail');
  assert.equal(dst[rightIdx + 3], 255);
});


